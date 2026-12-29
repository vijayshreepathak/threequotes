import { json, preflight } from "@/lib/cors";
import { exchangeCode, OAuthError, refreshTokens } from "@/lib/oauth";

export const OPTIONS = preflight;
export async function POST(request: Request) {
  try {
    const form = new URLSearchParams(await request.text());
    const get = (key: string) => form.get(key) ?? "";
    if (get("grant_type") === "authorization_code")
      return json(await exchangeCode({ code: get("code"), clientId: get("client_id"), redirectUri: get("redirect_uri"), verifier: get("code_verifier") }));
    if (get("grant_type") === "refresh_token") return json(await refreshTokens(get("refresh_token"), get("client_id")));
    throw new OAuthError("unsupported_grant_type", "Use authorization_code or refresh_token.");
  } catch (err) {
    if (err instanceof OAuthError) return json({ error: err.code, error_description: err.message }, 400);
    console.error("Token request failed:", err);
    return json({ error: "server_error" }, 500);
  }
}
