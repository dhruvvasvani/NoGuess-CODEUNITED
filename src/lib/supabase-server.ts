import { createHash } from "node:crypto";

export type SupabaseServerConfig = {
  url: string;
  secretKey: string;
};

export function getSupabaseServerConfig(): SupabaseServerConfig {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !secretKey || !secretKey.startsWith("sb_secret_")) {
    throw new Error("Supabase server credentials are not configured.");
  }
  const parsedUrl = new URL(url);
  if (process.env.NODE_ENV === "production" && parsedUrl.protocol !== "https:") {
    throw new Error("Supabase must use HTTPS in production.");
  }
  return { url, secretKey };
}

export function hashApprovalToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function supabaseFetch(
  config: SupabaseServerConfig,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  return fetch(`${config.url}/rest/v1/${path.replace(/^\/+/, "")}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: config.secretKey,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
}
