import { currentSession } from "@/lib/auth";
import { peekAll } from "@/lib/requests";

export async function GET() {
  const s = await currentSession();
  if (!s) return Response.json({ error: "signed_out" }, { status: 401 });
  return Response.json({ mark: await peekAll(s.workspaceId) }, { headers: { "Cache-Control": "no-store" } });
}
