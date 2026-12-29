import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Mark } from "@/components/marks";
import { currentSession } from "@/lib/auth";
import { getClient, redirectMatches } from "@/lib/oauth";

export const metadata: Metadata = { title: "Allow access", robots: { index: false } };

export default async function Authorize({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const p = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const client = p.client_id ? await getClient(p.client_id) : null;

  // Until the client and address check out, errors stay here. Redirecting to an unverified address would be an open redirect.
  if (!client || !p.redirect_uri || !redirectMatches(client.redirectUris, p.redirect_uri))
    return <main className="door carbon tall"><div className="sheet"><h1>This connection isn't recognised</h1><p>Remove Threequotes from your Claude connectors, add it again, and press Connect.</p></div></main>;

  const fail = (code: string) => { const u = new URL(p.redirect_uri!); u.searchParams.set("error", code); if (p.state) u.searchParams.set("state", p.state); redirect(u.toString()); };
  if (p.response_type !== "code") fail("unsupported_response_type");
  if (!p.code_challenge || p.code_challenge_method !== "S256") fail("invalid_request");

  const session = await currentSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => !!e[1]))}`)}`);

  const host = new URL(p.redirect_uri).hostname;
  return (
    <main className="door carbon tall">
      <form className="sheet" method="post" action="/oauth/decision">
        <span className="brand"><Mark />Threequotes</span>
        <h1>Let {client.name} work in {session.workspaceName}?</h1>
        <div>
          <p>It will be able to:</p>
          <ul style={{ listStyle: "disc", paddingLeft: "1.2rem", margin: ".4rem 0 .9rem" }}><li>read your requests, vendors and opened quotes</li><li>write and edit drafts</li><li>suggest answers and recommend who gets an order</li></ul>
          <p>It can't publish, contact vendors, see sealed prices or award an order. Those stay with you.</p>
        </div>
        <p className="small soft">Signed in as {session.email}. You'll be sent back to {host}.</p>
        {["client_id", "redirect_uri", "state", "code_challenge"].map((k) => <input key={k} type="hidden" name={k} value={p[k] ?? ""} />)}
        <div className="row"><button className="btn" name="allow" value="yes">Allow</button><button className="btn quiet" name="allow" value="no">Don't allow</button></div>
      </form>
    </main>
  );
}
