import { day, moment, quantity, rupees } from "@/lib/format";
import type { RequestView } from "@/lib/types";
import type { Run } from "./request-desk";

/** The request as vendors received it. Read only, because they've started pricing it. */
export function SentSheet({ view }: { view: RequestView; run: Run; busy: boolean }) {
  return (
    <section className="sheet form" aria-label="Request as sent">
      <h2>What vendors were asked for</h2>
      {view.brief && <p style={{ marginTop: ".6rem", whiteSpace: "pre-line", maxWidth: "68ch" }}>{view.brief}</p>}
      <dl className="facts">
        {view.deliverTo && <div className="wide"><dt>Deliver to</dt><dd>{view.deliverTo}</dd></div>}
        {view.deliverBy && <div><dt>Deliver by</dt><dd>{day(view.deliverBy)}</dd></div>}
        {view.paymentTerms && <div><dt>Payment</dt><dd>{view.paymentTerms}</dd></div>}
        <div><dt>Quotes close</dt><dd>{moment(view.closesAt)}</dd></div>
        {view.budgetPaise != null && <div><dt>Your budget, hidden from vendors</dt><dd>{rupees(view.budgetPaise)}</dd></div>}
      </dl>
      <table className="lines">
        <thead><tr><th>Item</th><th className="num" style={{ width: "8rem" }}>Quantity</th></tr></thead>
        <tbody>{view.items.map((i) => <tr key={i.id}><td className="what"><b style={{ fontWeight: 620 }}>{i.name}</b>{i.spec && <><br /><span className="small soft">{i.spec}</span></>}</td><td className="num">{quantity(i.qtyMilli)} {i.unit}</td></tr>)}</tbody>
      </table>
    </section>
  );
}
