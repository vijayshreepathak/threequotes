import { json, preflight } from "@/lib/cors";
import { appUrl } from "@/lib/url";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;
export async function GET() {
  const base = await appUrl();
  return json({
    issuer: base, authorization_endpoint: `${base}/oauth/authorize`, token_endpoint: `${base}/oauth/token`, registration_endpoint: `${base}/oauth/register`,
    scopes_supported: ["requests"], response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"],
  });
}
