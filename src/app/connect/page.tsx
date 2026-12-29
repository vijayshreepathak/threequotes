import type { Metadata } from "next";
import { disconnectAction } from "@/app/actions";
import { CopyLine } from "@/components/copy-line";
import { TopBar } from "@/components/top-bar";
import { currentSession } from "@/lib/auth";
import { stamp } from "@/lib/format";
import { connections } from "@/lib/oauth";
import { DEMO } from "@/lib/seed";
import { appUrl } from "@/lib/url";

export const metadata: Metadata = { title: "Connect Claude" };

const PROMPT = "Set up a request in Threequotes: 30 office chairs with lumbar support and 10 height-adjustable desks for our Pune office, delivered by the end of next month. Budget 6 lakh including GST. Ask Sahyadri Interiors, Deccan Workspace Supply and Mula Furniture.";

export default async function Connect() {
  const session = await currentSession();
  const [base, linked] = await Promise.all([appUrl(), session ? connections(session.userId) : []]);
  return (
    <>
      <TopBar session={session} page="connect" />
      <main className="wrap" style={{ maxWidth: "46rem", padding: "2.25rem 0 4rem", display: "grid", gap: "1.5rem" }}>
        <div><h1>Connect Claude</h1><p className="soft" style={{ marginTop: ".5rem", maxWidth: "60ch" }}>It takes about a minute, and there are no keys to copy. Your own Claude plan does the thinking. Threequotes has no AI in it.</p></div>
        <section className="sheet form">
          <ol className="steps">
            <li><div style={{ display: "grid", gap: ".6rem" }}><h3>Copy this address</h3><CopyLine text={`${base}/mcp`} /></div></li>
            <li><div><h3>Add it to Claude</h3><p>In Claude, open Settings, then Connectors. Choose “Add custom connector”, name it Threequotes and paste the address. If Claude asks how to sign in, keep OAuth.</p></div></li>
            <li><div><h3>Press Connect and sign in here</h3><p>{session ? `You're signed in as ${session.email}, so you only need to press Allow.` : <>Use your account, or the demo account: <b style={{ fontWeight: 620 }}>{DEMO.email}</b> with the password <b style={{ fontWeight: 620 }}>{DEMO.password}</b></>}</p></div></li>
            <li><div style={{ display: "grid", gap: ".6rem" }}><h3>Ask for something you need</h3><CopyLine text={PROMPT} /><p className="small soft">Keep your requests page open next to it. The draft appears there on its own.</p></div></li>
          </ol>
        </section>
        <p className="small soft">Using ChatGPT or another assistant that supports remote MCP servers with OAuth? The same address works there.</p>
        {session && (
          <section className="sheet panel">
            <h3>Connected now</h3>
            {linked.length ? <ul>{linked.map((c) => <li key={c.grantId} className="between" style={{ padding: ".5rem 0" }}><span>{c.name} <span className="small soft">since {stamp(c.since)}</span></span><form action={disconnectAction}><input type="hidden" name="grant" value={c.grantId} /><button className="link danger small">Disconnect</button></form></li>)}</ul> : <p className="soft">Nothing yet. Once Claude is connected, you can disconnect it here at any time.</p>}
          </section>
        )}
      </main>
    </>
  );
}
