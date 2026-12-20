import { createHmac } from "node:crypto";
import { createRuleFallback } from "@/lib/rule-engine";
import { getSupabaseServerConfig, supabaseFetch } from "@/lib/supabase-server";

export const maxDuration = 60;

type PriorReviewItem = {
  id: string;
  category: string;
  title: string;
  status: "confirmed" | "unclear" | "missing";
  quote: string | null;
};

const categories = new Set([
  "Deliverable",
  "Feature",
  "Timeline",
  "Design",
  "Responsibility",
  "Planning",
]);

function normalizeStatus(status: unknown): PriorReviewItem["status"] {
  const normalized = String(status ?? "").toLowerCase();
  if (normalized === "confirmed") return "confirmed";
  if (normalized === "missing") return "missing";
  return "unclear";
}

function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

function ruleFallbackResponse(
  original: string,
  language: "en" | "hi",
  reason: string,
): Response {
  return Response.json(
    {
      ...createRuleFallback(original, language),
      mode: "fast",
      fallback: true,
      fallbackReason: reason,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  let body: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    return jsonError("Invalid request body.", 400);
  }

  const requestText = typeof body?.request === "string" ? body.request.trim() : "";
  const reply = typeof body?.reply === "string" ? body.reply.trim() : "";
  const original = reply ? `${requestText}\n\nClient reply:\n${reply}` : requestText;
  const language = body?.language === "hi" ? "hi" : "en";
  const mode = body?.mode === "ai" ? "ai" : body?.mode === undefined || body.mode === "fast" ? "fast" : null;
  if (!mode) return jsonError("Choose either fast or AI review.", 400);
  if (requestText.length < 10) {
    return jsonError(
      language === "hi" ? "जाँच के लिए कम-से-कम 10 अक्षर लिखें।" : "Please enter at least 10 characters.",
      400,
    );
  }
  if (original.length > 5000) {
    return jsonError(
      language === "hi" ? "अनुरोध को 5,000 अक्षरों या उससे कम में रखें।" : "Please shorten the request to 5,000 characters or fewer.",
      400,
    );
  }
  if (reply && reply.length < 3) {
    return jsonError(
      language === "hi" ? "कम-से-कम 3 अक्षरों का क्लाइंट जवाब पेस्ट करें।" : "Paste a client reply of at least 3 characters.",
      400,
    );
  }

  const priorItems: PriorReviewItem[] = Array.isArray(body?.priorItems)
    ? body.priorItems.slice(0, 30).flatMap((value): PriorReviewItem[] => {
        if (typeof value !== "object" || value === null || Array.isArray(value)) return [];
        const item = value as Record<string, unknown>;
        const category = String(item.category ?? "");
        return [{
          id: typeof item.id === "string" ? item.id.slice(0, 100) : "",
          category: categories.has(category) ? category : "Planning",
          title: typeof item.title === "string" ? item.title.slice(0, 200) : "Requirement",
          status: normalizeStatus(item.status),
          quote: typeof item.quote === "string" ? item.quote.slice(0, 500) : null,
        }];
      })
    : [];

  const serviceUrl = process.env.REVIEW_API_URL?.trim();
  const serviceToken = process.env.REVIEW_API_TOKEN?.trim();
  if (!serviceUrl || !serviceToken) {
    if (mode === "fast") {
      return ruleFallbackResponse(
        original,
        language,
        language === "hi"
          ? "Python समीक्षा सेवा कॉन्फ़िगर नहीं है।"
          : "The Python review service is not configured.",
      );
    }
    return jsonError(
      language === "hi" ? "समीक्षा सेवा कॉन्फ़िगर नहीं है।" : "The review service is not configured.",
      503,
    );
  }

  let endpoint: URL;
  try {
    endpoint = new URL(serviceUrl);
  } catch {
    if (mode === "fast") {
      return ruleFallbackResponse(
        original,
        language,
        language === "hi" ? "Python सेवा का URL अमान्य है।" : "The Python service URL is invalid.",
      );
    }
    return jsonError(
      language === "hi" ? "समीक्षा सेवा का URL अमान्य है।" : "The review service URL is invalid.",
      503,
    );
  }
  if (
    (endpoint.protocol !== "https:" && process.env.NODE_ENV === "production") ||
    (endpoint.protocol !== "https:" && endpoint.protocol !== "http:")
  ) {
    if (mode === "fast") {
      return ruleFallbackResponse(
        original,
        language,
        language === "hi" ? "Python सेवा का सुरक्षित URL आवश्यक है।" : "The Python service URL is not secure.",
      );
    }
    return jsonError(
      language === "hi" ? "समीक्षा सेवा का सुरक्षित URL आवश्यक है।" : "The review service must use HTTPS in production.",
      503,
    );
  }

  if (mode === "ai") {
    let supabaseConfig: ReturnType<typeof getSupabaseServerConfig>;
    try {
      supabaseConfig = getSupabaseServerConfig();
    } catch {
      return jsonError(
        language === "hi"
          ? "AI समीक्षा उपलब्ध नहीं है क्योंकि उपयोग सुरक्षा कॉन्फ़िगर नहीं है।"
          : "Deep AI review is unavailable because usage protection is not configured.",
        503,
      );
    }

    const clientAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      || request.headers.get("x-real-ip")
      || "unknown";
    const clientHash = createHmac("sha256", supabaseConfig.secretKey)
      .update(`review:${clientAddress}`)
      .digest("hex");
    try {
      const limitResponse = await supabaseFetch(
        supabaseConfig,
        "rpc/consume_noguess_approval_limit",
        {
          method: "POST",
          body: JSON.stringify({ p_client_hash: clientHash }),
        },
      );
      if (!limitResponse.ok) {
        return jsonError(
          language === "hi"
            ? "AI समीक्षा अभी उपलब्ध नहीं है क्योंकि उपयोग सीमा जाँची नहीं जा सकी।"
            : "Deep AI review is unavailable because its usage limit could not be checked.",
          503,
        );
      }
      const allowed: unknown = await limitResponse.json();
      if (allowed !== true) {
        return jsonError(
          language === "hi"
            ? "इस नेटवर्क से एक घंटे में 5 AI समीक्षाओं की सीमा पूरी हो गई है।"
            : "This network has reached the limit of 5 Deep AI reviews per hour.",
          429,
        );
      }
    } catch {
      return jsonError(
        language === "hi"
          ? "AI समीक्षा अभी उपलब्ध नहीं है क्योंकि उपयोग सीमा जाँची नहीं जा सकी।"
          : "Deep AI review is unavailable because its usage limit could not be checked.",
        503,
      );
    }
  }

  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Review-Token": serviceToken,
      },
      body: JSON.stringify({
        request: requestText,
        reply: reply || null,
        priorItems,
        language,
        mode,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(55_000),
    });

    if (!upstream.ok) {
      const payload: unknown = await upstream.json().catch(() => null);
      const detail =
        typeof payload === "object" && payload !== null && "detail" in payload &&
        typeof payload.detail === "string"
          ? payload.detail
          : null;
      if (mode === "fast" && upstream.status !== 400 && upstream.status !== 422) {
        return ruleFallbackResponse(
          original,
          language,
          language === "hi"
            ? "Python सेवा अभी उपलब्ध नहीं है।"
            : "The Python service is unavailable.",
        );
      }
      const status = upstream.status >= 500 ? 503 : upstream.status;
      return jsonError(
        detail ?? (language === "hi" ? "समीक्षा पूरी नहीं हो सकी।" : "The review could not be completed."),
        status,
      );
    }

    const result: unknown = await upstream.json();
    if (typeof result !== "object" || result === null || !("items" in result)) {
      if (mode === "fast") {
        return ruleFallbackResponse(
          original,
          language,
          language === "hi"
            ? "Python सेवा से अमान्य जवाब मिला।"
            : "The Python service returned an invalid response.",
        );
      }
      return jsonError(
        language === "hi" ? "समीक्षा सेवा से अमान्य जवाब मिला।" : "The review service returned an invalid response.",
        502,
      );
    }
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      if (mode === "fast") {
        return ruleFallbackResponse(
          original,
          language,
          language === "hi"
            ? "Python सेवा से जवाब मिलने में अधिक समय लगा।"
            : "The Python service timed out.",
        );
      }
      return jsonError(
        language === "hi" ? "समीक्षा में समय अधिक लगा। फिर कोशिश करें।" : "The review timed out. Please try again.",
        504,
      );
    }
    if (mode === "fast") {
      return ruleFallbackResponse(
        original,
        language,
        language === "hi"
          ? "Python सेवा तक पहुँचा नहीं जा सका।"
          : "The Python service could not be reached.",
      );
    }
    return jsonError(
      language === "hi" ? "समीक्षा सेवा तक पहुँचा नहीं जा सका।" : "The review service could not be reached.",
      503,
    );
  }
}
