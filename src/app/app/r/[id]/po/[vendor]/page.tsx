import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { TopBar } from "@/components/top-bar";
import { requireSession } from "@/lib/auth";
import { lineTotal } from "@/lib/compare";
import { day, moment, orderNumber, quantity, refCode, rupees } from "@/lib/format";
import { getRequest } from "@/lib/requests";
import { UserError } from "@/lib/types";

export const metadata: Metadata = { title: "Purchase order" };

export default async function PurchaseOrder({ params }: { params: Promise<{ id: string; vendor: string }> }) {
  const { id, vendor: vendorId } = await params;
  const session = await requireSession(`/app/r/${id}/po/${vendorId}`);
  const r = await getRequest(session.workspaceId, id).catch((err) => { if (err instanceof UserError) notFound(); throw err; });
  const at = r.vendors.findIndex((v) => v.id === vendorId), vendor = r.vendors[at], quote = r.quotes?.find((q) => q.vendorId === vendorId);
  const items = r.items.filter((i) => r.award?.[i.id] === vendorId);
  if (!vendor || !quote || !items.length) notFound();

  const lines = items.map((i) => {
    const l = quote.lines.find((x) => x.itemId === i.id)!;
    const net = Math.round((i.qtyMilli * l.unitPaise!) / 1000), total = lineTotal(i.qtyMilli, l.unitPaise!, l.gstBp);
    return { i, l, net, tax: total - net, total };
  });
  const sum = (key: "net" | "tax" | "total") => lines.reduce((s, x) => s + x[key], 0);
  return (
    <>
      <TopBar session={session} />
      <div className="paper no-print between" style={{ margin: "1.5rem auto 0", padding: 0 }}><Link href={`/app/r/${id}`}>Back to the request</Link><PrintButton /></div>
      <main className="sheet paper">
        <div className="between" style={{ alignItems: "start" }}>
          <div><h1>Purchase order</h1><p style={{ marginTop: ".3rem", fontSize: "1.125rem" }}>{orderNumber(r.ref, at)}</p></div>
          {vendor.confirmedAt && <span className="stamp">Confirmed</span>}
        </div>
        <dl className="facts">
          <div><dt>From</dt><dd><b style={{ fontWeight: 640 }}>{session.workspaceName}</b></dd></div>
          <div><dt>To</dt><dd><b style={{ fontWeight: 640 }}>{vendor.name}</b>{vendor.phone && <><br />+{vendor.phone}</>}{vendor.email && <><br />{vendor.email}</>}</dd></div>
          <div><dt>Date</dt><dd>{moment(r.awardedAt!)}</dd></div>
          {r.deliverTo && <div className="wide"><dt>Deliver to</dt><dd>{r.deliverTo}</dd></div>}
          {r.deliverBy && <div><dt>Deliver by</dt><dd>{day(r.deliverBy)}</dd></div>}
          {r.paymentTerms && <div><dt>Payment</dt><dd>{r.paymentTerms}</dd></div>}
          <div><dt>Reference</dt><dd>{refCode(r.ref)}, {r.title}</dd></div>
        </dl>
        <table className="lines">
          <thead><tr><th>Item</th><th className="num">Quantity</th><th className="num">Unit price</th><th className="num">Amount</th><th className="num">GST</th><th className="num">Total</th></tr></thead>
          <tbody>
            {lines.map(({ i, l, net, tax, total }) => <tr key={i.id}><td className="what"><b style={{ fontWeight: 620 }}>{i.name}</b><br /><span className="small soft">{i.spec}{quote.remarks[i.id] ? `. Agreed: ${quote.remarks[i.id]}` : ""}</span></td><td className="num">{quantity(i.qtyMilli)} {i.unit}</td><td className="num">{rupees(l.unitPaise)}</td><td className="num">{rupees(net)}</td><td className="num">{rupees(tax)}<br /><span className="small soft">{l.gstBp / 100}%</span></td><td className="num">{rupees(total)}</td></tr>)}
          </tbody>
        </table>
        <dl className="sums">
          <div><dt>Amount before GST</dt><dd>{rupees(sum("net"))}</dd></div>
          <div><dt>GST</dt><dd>{rupees(sum("tax"))}</dd></div>
          <div><dt>Delivery, tax included</dt><dd>{quote.deliveryChargePaise ? rupees(quote.deliveryChargePaise) : "Free"}</dd></div>
          <div className="last"><dt>Order total</dt><dd>{rupees(sum("total") + quote.deliveryChargePaise)}</dd></div>
        </dl>
        {quote.note && <p className="small" style={{ marginTop: "1.5rem" }}><b>From the vendor's quote.</b> {quote.note}</p>}
        <p className="small soft" style={{ marginTop: "1.5rem" }}>{vendor.confirmedAt ? `${vendor.name} confirmed this order on ${moment(vendor.confirmedAt)}.` : `${vendor.name} hasn't confirmed this order yet.`}</p>
      </main>
    </>
  );
}
