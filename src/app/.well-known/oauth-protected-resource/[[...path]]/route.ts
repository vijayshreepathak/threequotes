import { json, preflight } from "@/lib/cors";
import { appUrl } from "@/lib/url";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;
export async function GET() {
  const base = await appUrl();
  return json({ resource: `${base}/mcp`, resource_name: "Threequotes", authorization_servers: [base], scopes_supported: ["requests"], bearer_methods_supported: ["header"] });
}
