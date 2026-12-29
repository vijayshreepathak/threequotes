import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/top-bar";
import { requireSession } from "@/lib/auth";
import { rupeesRounded, stamp } from "@/lib/format";
import { vendorBook } from "@/lib/requests";

export const metadata: Metadata = { title: "Vendors" };

const replies = (hours: number | null) => (hours == null ? "" : hours < 1 ? "Within the hour" : hours < 36 ? `About ${Math.round(hours)} hours` : `About ${Math.round(hours / 24)} days`);

export default async function VendorBook() {
  const session = await requireSession("/app/vendors");
  const book = await vendorBook(session.workspaceId);
  return (
    <>
      <TopBar session={session} page="vendors" />
      <main className="wrap" style={{ paddingBottom: "4rem" }}>
        <div className="list-head"><h1>Vendors</h1><p className="soft" style={{ marginTop: ".4rem", maxWidth: "60ch" }}>Everyone you've asked for a price, and whether they answered. Claude reads this when you say “ask the usual people”.</p></div>
        {book.length ? (
          <div className="sheet book-wrap" tabIndex={0} role="region" aria-label="Vendor history">
            <table className="book">
              <thead><tr><th>Vendor</th><th>Answers</th><th>Usually replies in</th><th className="num">Orders won</th><th className="num">Total ordered</th><th className="num">Last asked</th></tr></thead>
              <tbody>
                {book.map((v) => (
                  <tr key={v.name}>
                    <td><b style={{ fontWeight: 620 }}>{v.name}</b><br /><span className="small soft">{v.phone ? `+${v.phone}` : v.email || "No contact saved"}</span></td>
                    <td><span className="pips" aria-hidden="true">{Array.from({ length: Math.min(v.invited, 8) }, (_, n) => <i key={n} className={n < Math.min(v.quoted, 8) ? "on" : ""} />)}</span><span className="small">Quoted {v.quoted} of {v.invited}</span></td>
                    <td data-label="Usually replies in">{replies(v.replyHours) || <span className="soft">Not known yet</span>}</td>
                    <td className="num" data-label="Orders won">{v.won || <span className="soft">None</span>}</td>
                    <td className="num" data-label="Total ordered">{v.spendPaise ? rupeesRounded(v.spendPaise) : <span className="soft">None</span>}</td>
                    <td className="num small soft" data-label="Last asked">{stamp(v.lastAsked).split(",")[0]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="sheet empty"><h2>No vendors yet</h2><p className="soft" style={{ maxWidth: "38ch" }}>They appear here once you publish a request. You don't need to fill in anything.</p><Link href="/app" className="btn">Go to requests</Link></div>}
      </main>
    </>
  );
}
