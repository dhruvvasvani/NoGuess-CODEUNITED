import { createHmac, randomBytes } from "node:crypto";
import type { ApprovalSnapshot } from "@/lib/approval-types";
import type { ScopeProtection } from "@/lib/review";
import { getSupabaseServerConfig, hashApprovalToken, supabaseFetch } from "@/lib/supabase-server";

function isText(value: unknown, maximum: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maximum;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isScopeProtection(value: unknown): value is ScopeProtection {
  if (!isRecord(value)) return false;
  const domains = new Set(["ecommerce", "portfolio", "mobile", "general"]);
  const levels = new Set(["low", "medium", "high"]);
  const priorities = new Set(["High", "Medium", "Low"]);
  const validBlindSpots = Array.isArray(value.blindSpots) &&
    value.blindSpots.length <= 20 &&
    value.blindSpots.every((spot) =>
      isRecord(spot) &&
      typeof spot.id === "string" &&
      /^[a-z0-9-]{1,60}$/i.test(spot.id) &&
      isText(spot.title, 160) &&
      isText(spot.whyItMatters, 500) &&
      isText(spot.question, 500) &&
      priorities.has(String(spot.priority)) &&
      typeof spot.addressed === "boolean" &&
      (spot.options === undefined ||
        (Array.isArray(spot.options) &&
          spot.options.length <= 8 &&
          spot.options.every((option) => isText(option, 100)))),
    );
  const validAlerts = Array.isArray(value.alerts) &&
    value.alerts.length <= 20 &&
    value.alerts.every((alert) =>
      isRecord(alert) &&
      typeof alert.id === "string" &&
      /^[a-z0-9-]{1,60}$/i.test(alert.id) &&
      ["high", "medium"].includes(String(alert.level)) &&
      isText(alert.text, 800) &&
      (alert.question === undefined || isText(alert.question, 500)),
    );
  const validMilestones = Array.isArray(value.milestones) &&
    value.milestones.length <= 5 &&
    value.milestones.every((milestone) =>
      isRecord(milestone) &&
      isText(milestone.title, 200) &&
      isText(milestone.date, 100),
    );

  return (
    typeof value.domain === "string" &&
    domains.has(value.domain) &&
    isText(value.domainLabel, 100) &&
    typeof value.riskScore === "number" &&
    Number.isFinite(value.riskScore) &&
    value.riskScore >= 1 &&
    value.riskScore <= 10 &&
    typeof value.riskLevel === "string" &&
    levels.has(value.riskLevel) &&
    validBlindSpots &&
    validAlerts &&
    validMilestones &&
    typeof value.milestoneNote === "string" &&
    value.milestoneNote.length <= 500 &&
    typeof value.outOfScopeClause === "string" &&
    value.outOfScopeClause.length <= 4000
  );
}

function parseSnapshot(value: unknown): ApprovalSnapshot | null {
  if (!isRecord(value)) return null;
  const snapshot = value;
  const validQuestions = Array.isArray(snapshot.questions) &&
    snapshot.questions.length <= 12 &&
    snapshot.questions.every((question) =>
      isRecord(question) &&
      typeof question.id === "string" &&
      /^[a-z0-9-]{1,60}$/i.test(question.id) &&
      isText(question.text, 500) &&
      ["High", "Medium", "Low"].includes(String(question.priority)) &&
      (question.options === undefined ||
        (Array.isArray(question.options) &&
          question.options.length <= 8 &&
          question.options.every((option) => isText(option, 100)))),
    );
  if (
    (snapshot.language !== "en" && snapshot.language !== "hi") ||
    !isText(snapshot.projectName, 120) ||
    !isText(snapshot.brief, 12000) ||
    typeof snapshot.checklist !== "string" ||
    snapshot.checklist.length > 12000 ||
    typeof snapshot.outOfScopeClause !== "string" ||
    snapshot.outOfScopeClause.length > 4000 ||
    !validQuestions ||
    !isScopeProtection(snapshot.scopeProtection) ||
    typeof snapshot.includePaymentSplit !== "boolean"
  ) {
    return null;
  }

  return snapshot as ApprovalSnapshot;
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 64 * 1024) {
    return Response.json({ error: "Request body is too large." }, { status: 413 });
  }

  let body: { snapshot?: unknown } | null = null;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const snapshot = parseSnapshot(body?.snapshot);
  const language = snapshot?.language ?? "en";
  if (!snapshot) {
    return Response.json({
      error: language === "hi"
        ? "शेयर करने के लिए ब्रीफ़ या सवाल अधूरे हैं। कृपया उन्हें जाँचें और फिर कोशिश करें।"
        : "The brief or questions are incomplete. Review them and try again.",
    }, { status: 400 });
  }

  let config;
  try {
    config = getSupabaseServerConfig();
  } catch {
    return Response.json({
      error: language === "hi"
        ? "Supabase सेटअप नहीं है। SUPABASE_URL और SUPABASE_SERVICE_ROLE_KEY जोड़ें।"
        : "Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    }, { status: 503 });
  }

  const clientAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")
    || "unknown";
  const clientHash = createHmac("sha256", config.serviceRoleKey).update(clientAddress).digest("hex");

  try {
    const limitResponse = await supabaseFetch(config, "rpc/consume_noguess_approval_limit", {
      method: "POST",
      body: JSON.stringify({ p_client_hash: clientHash }),
    });
    if (!limitResponse.ok) {
      return Response.json({
        error: language === "hi"
          ? "लिंक सेवा अभी उपलब्ध नहीं है। Supabase माइग्रेशन जाँचें।"
          : "The link service is unavailable. Check that the Supabase migration was applied.",
      }, { status: 503 });
    }

    const allowed = await limitResponse.json();
    if (allowed !== true) {
      return Response.json({
        error: language === "hi"
          ? "इस नेटवर्क से बहुत सारे लिंक बनाए गए हैं। एक घंटे बाद फिर कोशिश करें।"
          : "Too many links were created from this network. Try again in an hour.",
      }, { status: 429 });
    }

    const token = randomBytes(32).toString("base64url");
    const tokenHash = hashApprovalToken(token);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const insertResponse = await supabaseFetch(config, "noguess_approvals", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        token_hash: tokenHash,
        snapshot,
        expires_at: expiresAt,
      }),
    });
    if (!insertResponse.ok) {
      return Response.json({
        error: language === "hi"
          ? "क्लाइंट लिंक सेव नहीं हो सका। Supabase सेटअप और फिर कोशिश जाँचें।"
          : "The client link could not be saved. Check Supabase setup and try again.",
      }, { status: 502 });
    }

    return Response.json(
      { path: `/approval/${token}`, expiresAt },
      { status: 201 },
    );
  } catch {
    return Response.json({
      error: language === "hi"
        ? "लिंक सेवा से जुड़ा नहीं जा सका। Supabase सेटअप जाँचें और फिर कोशिश करें।"
        : "The link service could not be reached. Check Supabase setup and try again.",
    }, { status: 502 });
  }
}
