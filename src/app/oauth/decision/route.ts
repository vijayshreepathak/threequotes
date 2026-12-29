import { currentSession } from "@/lib/auth";
import { getClient, issueCode, redirectMatches } from "@/lib/oauth";
import { appUrl } from "@/lib/url";

/** Receives the Allow / Don't allow form. Everything is checked again, because form fields can be edited. */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== "null" && origin !== new URL(await appUrl()).origin) return new Response("This form was sent from another site.", { status: 403 });
  const session = await currentSession();
  if (!session) return new Response("Your sign-in expired. Go back to Claude and connect again.", { status: 401 });

  const form = await request.formData();
  const get = (key: string) => String(form.get(key) ?? "");
  const client = await getClient(get("client_id"));
  const redirectUri = get("redirect_uri");
  if (!client || !redirectMatches(client.redirectUris, redirectUri)) return new Response("This connection request isn't valid.", { status: 400 });

  const target = new URL(redirectUri);
  if (get("state")) target.searchParams.set("state", get("state"));
  if (get("allow") === "yes") target.searchParams.set("code", await issueCode(session.userId, client.id, redirectUri, get("code_challenge")));
  else target.searchParams.set("error", "access_denied");
  // 303 turns the POST into a GET at the other end.
  return new Response(null, { status: 303, headers: { Location: target.toString(), "Cache-Control": "no-store" } });
}
