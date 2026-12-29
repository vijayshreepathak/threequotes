import { currentSession } from "@/lib/auth";
import { getRequest, peek } from "@/lib/requests";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await currentSession();
  if (!s) return Response.json({ error: "signed_out" }, { status: 401 });
  const { id } = await params;
  const now = await peek(s.workspaceId, id);
  if (!now) return Response.json({ error: "gone" }, { status: 404 });
  const seen = new URL(request.url).searchParams.get("seen");
  if (seen === `${now.version}.${now.status}`) return Response.json({ same: true }, { headers: { "Cache-Control": "no-store" } });
  return Response.json({ view: await getRequest(s.workspaceId, id) }, { headers: { "Cache-Control": "no-store" } });
}
