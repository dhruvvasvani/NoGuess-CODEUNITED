import type { ApprovalResponse, ApprovalSnapshot } from "@/lib/approval-types";
import type { AppLanguage } from "@/lib/messages";
import { getSupabaseServerConfig, hashApprovalToken, supabaseFetch } from "@/lib/supabase-server";

type ApprovalRow = {
  snapshot: ApprovalSnapshot;
  answers: Record<string, string> | null;
  client_name: string | null;
  responded_at: string | null;
  approved_at: string | null;
  expires_at: string;
};

const selection = "snapshot,answers,client_name,responded_at,approved_at,expires_at";

function isValidToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}

function failure(language: AppLanguage, code: string, english: string, hindi: string, status: number) {
  return Response.json({ code, error: language === "hi" ? hindi : english }, { status });
}

async function findApproval(config: ReturnType<typeof getSupabaseServerConfig>, token: string): Promise<ApprovalRow | null> {
  const params = new URLSearchParams({
    token_hash: `eq.${hashApprovalToken(token)}`,
    select: selection,
    limit: "1",
  });
  const response = await supabaseFetch(config, `noguess_approvals?${params.toString()}`);
  if (!response.ok) throw new Error("Approval lookup failed.");
  const rows = await response.json() as ApprovalRow[];
  return rows[0] ?? null;
}

function toPublicResponse(row: ApprovalRow): ApprovalResponse {
  return {
    snapshot: row.snapshot,
    answers: row.answers,
    clientName: row.client_name,
    respondedAt: row.responded_at,
    approvedAt: row.approved_at,
    expiresAt: row.expires_at,
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!isValidToken(token)) {
    return failure("en", "INVALID_LINK", "This approval link is invalid.", "यह मंज़ूरी लिंक गलत है।", 404);
  }

  let config: ReturnType<typeof getSupabaseServerConfig>;
  try {
    config = getSupabaseServerConfig();
  } catch {
    return failure("en", "APPROVAL_STORAGE_UNAVAILABLE", "Approval storage is not configured.", "मंज़ूरी सेवा सेटअप नहीं है।", 503);
  }

  try {
    const row = await findApproval(config, token);
    if (!row) {
      return failure("en", "INVALID_LINK", "This approval link is invalid.", "यह मंज़ूरी लिंक गलत है।", 404);
    }
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      return failure(row.snapshot.language, "LINK_EXPIRED", "This approval link has expired.", "इस मंज़ूरी लिंक की समय-सीमा निकल गई है।", 410);
    }
    return Response.json(toPublicResponse(row), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return failure("en", "APPROVAL_STORAGE_ERROR", "Could not load this approval link.", "मंज़ूरी लिंक लोड नहीं हो सका।", 502);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!isValidToken(token)) {
    return failure("en", "INVALID_LINK", "This approval link is invalid.", "यह मंज़ूरी लिंक गलत है।", 404);
  }

  let body: { answers?: unknown; clientName?: unknown; approved?: unknown };
  try {
    body = await request.json();
  } catch {
    return failure("en", "INVALID_BODY", "The response could not be read.", "जवाब पढ़ा नहीं जा सका।", 400);
  }

  let config: ReturnType<typeof getSupabaseServerConfig>;
  try {
    config = getSupabaseServerConfig();
  } catch {
    return failure("en", "APPROVAL_STORAGE_UNAVAILABLE", "Approval storage is not configured.", "मंज़ूरी सेवा सेटअप नहीं है।", 503);
  }

  try {
    const row = await findApproval(config, token);
    if (!row) {
      return failure("en", "INVALID_LINK", "This approval link is invalid.", "यह मंज़ूरी लिंक गलत है।", 404);
    }
    const language = row.snapshot.language;
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      return failure(language, "LINK_EXPIRED", "This approval link has expired.", "इस मंज़ूरी लिंक की समय-सीमा निकल गई है।", 410);
    }
    if (row.responded_at) {
      return failure(language, "ALREADY_RESPONDED", "A response has already been submitted.", "जवाब पहले ही भेजा जा चुका है।", 409);
    }
    if (body.approved !== true || !body.answers || typeof body.answers !== "object" || Array.isArray(body.answers)) {
      return failure(language, "INVALID_RESPONSE", "Confirm the scope and provide your answers.", "दायरे की पुष्टि करें और सभी सवालों के जवाब दें।", 400);
    }

    const answers = body.answers as Record<string, unknown>;
    const expectedIds = new Set(row.snapshot.questions.map((question) => question.id));
    const answerIds = Object.keys(answers);
    if (
      answerIds.length !== expectedIds.size ||
      answerIds.some((id) => !expectedIds.has(id)) ||
      row.snapshot.questions.some((question) => {
        const answer = answers[question.id];
        if (typeof answer !== "string" || !answer.trim() || answer.length > 2000) return true;
        if (!question.options?.length || question.options.includes(answer)) return false;
        const isOtherAnswer = question.options.some((option) => option === "Other" || option === "अन्य");
        return !(isOtherAnswer && /^(?:Other|अन्य):\s*\S/i.test(answer));
      })
    ) {
      return failure(language, "ANSWERS_REQUIRED", "Please answer every question before confirming the scope.", "दायरे की पुष्टि करने से पहले हर सवाल का जवाब दें।", 400);
    }

    const clientName = typeof body.clientName === "string" ? body.clientName.trim().slice(0, 120) : "";
    const respondedAt = new Date().toISOString();
    const params = new URLSearchParams({
      token_hash: `eq.${hashApprovalToken(token)}`,
      responded_at: "is.null",
      expires_at: `gt.${respondedAt}`,
      select: selection,
    });
    const updateResponse = await supabaseFetch(config, `noguess_approvals?${params.toString()}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        answers,
        client_name: clientName || null,
        responded_at: respondedAt,
        approved_at: respondedAt,
      }),
    });
    if (!updateResponse.ok) {
      return failure(language, "APPROVAL_STORAGE_ERROR", "Could not save your approval. Please try again.", "आपकी मंज़ूरी सेव नहीं हो सकी। फिर कोशिश करें।", 502);
    }
    const updatedRows = await updateResponse.json() as ApprovalRow[];
    if (!updatedRows.length) {
      return failure(language, "ALREADY_RESPONDED", "A response has already been submitted.", "जवाब पहले ही भेजा जा चुका है।", 409);
    }
    return Response.json(toPublicResponse(updatedRows[0]), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return failure("en", "APPROVAL_STORAGE_ERROR", "Could not save your approval. Please try again.", "आपकी मंज़ूरी सेव नहीं हो सकी। फिर कोशिश करें।", 502);
  }
}
