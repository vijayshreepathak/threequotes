import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CORS, json, preflight } from "@/lib/cors";
import { buildMcpServer } from "@/lib/mcp";
import { actorForToken } from "@/lib/oauth";
import { appUrl } from "@/lib/url";

export const maxDuration = 30;
export const OPTIONS = preflight;

/** Stateless: each call stands alone, so any serverless instance can answer it. */
export async function POST(request: Request) {
  const base = await appUrl();
  const token = /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const actor = token ? await actorForToken(token) : null;
  if (!actor) {
    const error = token ? `error="invalid_token", ` : "";
    return json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Sign in to Threequotes to use this connector." } }, 401, {
      "WWW-Authenticate": `Bearer ${error}resource_metadata="${base}/.well-known/oauth-protected-resource/mcp", scope="requests"`,
    });
  }
  const server = buildMcpServer(actor, base);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  const response = await transport.handleRequest(request);
  for (const [k, v] of Object.entries(CORS)) response.headers.set(k, v);
  return response;
}

/** No server-to-client stream is offered. People who open the address in a browser get told what it is. */
export async function GET(request: Request) {
  if (request.headers.get("accept")?.includes("text/html")) return Response.redirect(`${await appUrl()}/connect`, 302);
  return json({ error: "Send MCP requests with POST." }, 405, { Allow: "POST, OPTIONS" });
}
export const DELETE = () => json({ error: "This server keeps no sessions." }, 405, { Allow: "POST, OPTIONS" });
