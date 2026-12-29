import type { Metadata } from "next";
import Link from "next/link";
import { LiveList } from "@/components/live-list";
import { RequestList } from "@/components/request-list";
import { NewRequest, TopBar } from "@/components/top-bar";
import { requireSession } from "@/lib/auth";
import { listRequests, peekAll } from "@/lib/requests";
import { demoGuide } from "@/lib/seed";
import { nextAction } from "@/lib/status";

export const metadata: Metadata = { title: "Requests" };

const WORDS = ["Nothing needs", "One request needs", "Two requests need", "Three requests need", "Four requests need", "Five requests need"];

export default async function Requests() {
  const session = await requireSession("/app");
  const [mark, requests, guide] = await Promise.all([peekAll(session.workspaceId), listRequests(session.workspaceId), session.isDemo ? demoGuide(session.workspaceId) : null]);
  const waiting = requests.filter((r) => nextAction({ ...r, quoted: r.vendors.filter((v) => v.quoted).length })).length;
  const headline = !requests.length ? "Requests" : `${WORDS[waiting] ?? `${waiting} requests need`} you${waiting ? "" : " right now"}`;
  return (
    <>
      <TopBar session={session} page="requests" />
      <LiveList mark={mark} />
      <main className="wrap" style={{ paddingBottom: "4rem" }}>
        <div className="list-head between">
          <h1>{headline}</h1>
          <NewRequest />
        </div>
        {guide && (
          <nav className="guide" aria-label="Things to try in this demo">
            {guide.sealed && <Link href={`/app/r/${guide.sealed}`}><b>Open three sealed quotes</b><span className="small">Bidding has ended on the Bengaluru furniture.</span></Link>}
            {guide.vendor && <a href={`/q/${guide.vendor}`} target="_blank" rel="noreferrer"><b>Quote as a vendor</b><span className="small">See the page a laptop dealer gets. Opens in a new tab.</span></a>}
            {guide.draft && <Link href={`/app/r/${guide.draft}`}><b>Edit what Claude wrote</b><span className="small">Change a quantity, then publish it.</span></Link>}
            <Link href="/connect"><b>Connect your own Claude</b><span className="small">Then ask for something. It appears on this page.</span></Link>
          </nav>
        )}
        <RequestList requests={requests} now={Date.now()} />
        {!requests.length && (
          <div className="sheet empty">
            <h2>Nothing to buy yet</h2>
            <p className="soft" style={{ maxWidth: "36ch" }}>Connect Claude and tell it what you need. The request shows up here, ready to check.</p>
            <div className="row"><Link href="/connect" className="btn">Connect Claude</Link><NewRequest quiet /></div>
          </div>
        )}
      </main>
    </>
  );
}
