import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { TopBar } from "@/components/top-bar";
import { requireSession } from "@/lib/auth";
import { lineTotal, planTotal } from "@/lib/compare";
import { day, moment, quantity, refCode, rupees, rupeesRounded } from "@/lib/format";
import { getRequest } from "@/lib/requests";
import { UserError } from "@/lib/types";

export const metadata: Metadata = { title: "Award note" };

/** One page that answers what an approver asks: who was invited, what they quoted, who won and why. */
export default async function AwardNote({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession(`/app/r/${id}/note`);
  const r = await getRequest(session.workspaceId, id).catch((err) => { if (err instanceof UserError) notFound(); throw err; });
  if (!r.award || !r.quotes || !r.comparison) redirect(`/app/r/${id}`);
  const plan = planTotal(r.award, r.items, r.quotes);
  const name = (v: string) => r.vendors.find((x) => x.id === v)?.name;
  return (
    <>
      <TopBar session={session} />
      <div className="paper no-print between" style={{ margin: "1.5rem auto 0", padding: 0 }}><Link href={`/app/r/${id}`}>Back to the request</Link><PrintButton /></div>
      <main className="sheet paper">
        <div className="between" style={{ alignItems: "start" }}>
          <div><h1>Award note {refCode(r.ref)}</h1><p className="soft" style={{ marginTop: ".3rem" }}>{r.title}<br />{session.workspaceName}</p></div>
          <span className="stamp">Awarded</span>
        </div>
        <dl className="facts">
          <div><dt>Total with GST and delivery</dt><dd><b style={{ fontSize: "1.375rem", fontWeight: 690 }}>{rupeesRounded(plan.totalPaise)}</b></dd></div>
          {r.budgetPaise != null && <div><dt>Budget</dt><dd>{rupees(r.budgetPaise)}</dd></div>}
          <div><dt>Awarded on</dt><dd>{moment(r.awardedAt!)}</dd></div>
          {r.deliverBy && <div><dt>Needed by</dt><dd>{day(r.deliverBy)}</dd></div>}
          {r.paymentTerms && <div><dt>Payment</dt><dd>{r.paymentTerms}</dd></div>}
          <div className="wide"><dt>Reason</dt><dd style={{ whiteSpace: "pre-line" }}>{r.awardNote || "Lowest total cost for the items ordered."}</dd></div>
        </dl>
        {plan.vendorIds.map((v) => {
          const q = r.quotes!.find((x) => x.vendorId === v)!;
          const lines = r.items.filter((i) => r.award![i.id] === v).map((i) => { const l = q.lines.find((x) => x.itemId === i.id)!; return { i, l, total: lineTotal(i.qtyMilli, l.unitPaise!, l.gstBp) }; });
          return (
            <section key={v} style={{ marginTop: "2rem", breakInside: "avoid" }}>
              <h2>Order to {name(v)}</h2>
              <table className="lines" style={{ marginTop: ".6rem" }}>
                <thead><tr><th>Item</th><th className="num">Quantity</th><th className="num">Unit price</th><th className="num">GST</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {lines.map(({ i, l, total }) => <tr key={i.id}><td className="what"><b style={{ fontWeight: 620 }}>{i.name}</b><br /><span className="small soft">{i.spec}{q.remarks[i.id] ? `. Vendor remark: ${q.remarks[i.id]}` : ""}</span></td><td className="num">{quantity(i.qtyMilli)} {i.unit}</td><td className="num">{rupees(l.unitPaise)}</td><td className="num">{l.gstBp / 100}%</td><td className="num">{rupees(total)}</td></tr>)}
                  {q.deliveryChargePaise > 0 && <tr><td className="what">Delivery charge</td><td /><td /><td /><td className="num">{rupees(q.deliveryChargePaise)}</td></tr>}
                  <tr><td className="what"><b>Total for {name(v)}</b></td><td /><td /><td /><td className="num"><b>{rupees(lines.reduce((s, x) => s + x.total, 0) + q.deliveryChargePaise)}</b></td></tr>
                </tbody>
              </table>
            </section>
          );
        })}
        <section style={{ marginTop: "2rem", breakInside: "avoid" }}>
          <h2>Everyone who was asked</h2>
          <table className="lines" style={{ marginTop: ".6rem" }}>
            <thead><tr><th>Vendor</th><th>Reply</th><th className="num">Full quote</th></tr></thead>
            <tbody>{r.vendors.map((v) => { const t = r.comparison!.vendors.find((x) => x.vendorId === v.id); return <tr key={v.id}><td className="what">{v.name}</td><td>{t ? `${t.deliveryDays} days to deliver${t.missing.length ? `, ${t.missing.length} not priced` : ""}` : v.declinedAt ? `Declined${v.declineReason ? `: ${v.declineReason}` : ""}` : "No reply"}</td><td className="num">{t ? rupees(t.totalPaise) : ""}</td></tr>; })}</tbody>
          </table>
        </section>
        <p className="small soft" style={{ marginTop: "2rem" }}>Quotes were sealed until {r.openedAt ? moment(r.openedAt) : "bidding closed"}.</p>
      </main>
    </>
  );
}
