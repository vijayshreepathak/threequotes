import { json, preflight } from "@/lib/cors";
import { OAuthError, registerClient } from "@/lib/oauth";

export const OPTIONS = preflight;
export async function POST(request: Request) {
  try {
    return json(await registerClient(await request.json().catch(() => null)), 201);
  } catch (err) {
    if (err instanceof OAuthError) return json({ error: err.code, error_description: err.message }, 400);
    console.error("Client registration failed:", err);
    return json({ error: "server_error" }, 500);
  }
}
