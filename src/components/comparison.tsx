"use client";
import { animate, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { awardRequest } from "@/app/actions";
import { planTotal, type Picks } from "@/lib/compare";
import { day, listNames, quantity, rupees, rupeesRounded, stamp } from "@/lib/format";
import { AgainstBudget } from "./against-budget";
import { paperVar } from "./marks";
import type { DeskProps } from "./request-desk";

const same = (a: Picks, b: Picks) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => a[x] === b[x]); };

/** Counts to the new amount, so a change of vendor is something you see happen. */
function Amount({ paise }: { paise: number }) {
  const node = useRef<HTMLElement>(null), last = useRef(paise);
  useEffect(() => {
    const from = last.current; last.current = paise;
    if (from === paise || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { if (node.current) node.current.textContent = rupeesRounded(paise); return; }
    const run = animate(from, paise, { duration: 0.45, ease: "easeOut", onUpdate: (v) => { if (node.current) node.current.textContent = rupeesRounded(v); } });
    return () => run.stop();
  }, [paise]);
  return <b ref={node}>{rupeesRounded(paise)}</b>;
}

export function Comparison({ view, run, busy, orders }: DeskProps & { orders?: ReactNode }) {
  const c = view.comparison!, quotes = view.quotes!;
  const done = view.status === "awarded";
  const [picks, setPicks] = useState<Picks>(() => view.award ?? c.bestSplit?.picks ?? {});
  const [reason, setReason] = useState("");
  const box = useRef<HTMLDialogElement>(null);

  const color = (id: string) => view.vendors.findIndex((v) => v.id === id);
  const name = (id: string) => view.vendors.find((v) => v.id === id)?.name ?? "";
  const plan = useMemo(() => planTotal(picks, view.items, quotes), [picks, view.items, quotes]);
  // Against the cheapest way to buy the same lines, which is also what the server checks.
  const cheapestSame = c.bestSplit && same(Object.fromEntries(Object.keys(picks).map((k) => [k, ""])), Object.fromEntries(Object.keys(c.bestSplit.picks).map((k) => [k, ""]))) ? c.bestSplit.totalPaise : null;
  const extra = cheapestSame == null ? 0 : plan.totalPaise - cheapestSame;
  const names = plan.vendorIds.map(name);
  const overBudget = view.budgetPaise == null ? null : plan.totalPaise - view.budgetPaise;
  const late = c.vendors.filter((v) => plan.vendorIds.includes(v.vendorId) && v.late);

  const plans = [
    c.bestSplit && { label: c.bestSplit.vendorIds.length > 1 ? `Cheapest mix, ${c.bestSplit.vendorIds.length} vendors` : `Cheapest, all from ${name(c.bestSplit.vendorIds[0])}`, plan: c.bestSplit, picks: c.bestSplit.picks },
    c.bestSingle && c.bestSplit && c.bestSplit.vendorIds.length > 1 && { label: `Everything from ${name(c.bestSingle.vendorIds[0])}`, plan: c.bestSingle, picks: c.bestSingle.picks },
    view.recommendationPicks && { label: "What Claude recommends", plan: planTotal(view.recommendationPicks, view.items, quotes), picks: view.recommendationPicks },
  ].filter(Boolean) as { label: string; plan: { totalPaise: number; vendorIds: string[] }; picks: Picks }[];

  return (
    <div>
      {done ? (
        <><div className="sheet tray awarded-head">
          <div>
            <h2>{rupeesRounded(plan.totalPaise)} to {listNames(names)}</h2>
            <p className="soft" style={{ marginTop: ".3rem" }}>{view.awardNote || "The cheapest option was chosen, so no reason was needed."}</p>
            {c.bestSingle && c.bestSingle.totalPaise > plan.totalPaise && !plan.unfilled.length && <p className="saved">{rupeesRounded(c.bestSingle.totalPaise - plan.totalPaise)} less than buying everything from one vendor</p>}
          </div>
          <motion.span className="stamp" initial={{ scale: 2.2, opacity: 0, rotate: 8 }} animate={{ scale: 1, opacity: 1, rotate: -5 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>Awarded {view.awardedAt && stamp(view.awardedAt).split(",")[0]}</motion.span>
          <div className="row"><Link className="btn" href={`/app/r/${view.id}/note`}>Award note for finance</Link><a className="btn quiet" href={`/api/requests/${view.id}/csv`} download>Download CSV</a></div>
        </div>{orders}</>
      ) : (
        <>
          {view.recommendation && <div className="advice" style={{ marginBottom: "1rem" }}><h3>Claude's recommendation</h3><p style={{ maxWidth: "72ch", whiteSpace: "pre-line" }}>{view.recommendation}</p></div>}
          <div className="plans" style={{ marginBottom: "1rem" }}>
            {plans.map((p) => (
              <button key={p.label} className="plan" aria-pressed={same(p.picks, picks)} onClick={() => setPicks(p.picks)}>
                <span className="small">{p.label}</span><b>{rupeesRounded(p.plan.totalPaise)}</b>
                <span className="small soft">{c.vendors.some((v) => p.plan.vendorIds.includes(v.vendorId) && v.late) ? "Part of it misses your delivery date" : view.deliverBy ? "Arrives by your date" : "GST and delivery included"}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {view.budgetPaise != null && plan.totalPaise > 0 && (
        <AgainstBudget budget={view.budgetPaise} missing={c.vendors.filter((v) => v.missing.length).map((v) => v.vendorName)}
          rows={[{ key: "me", label: done ? "Awarded" : "Your choice", paise: plan.totalPaise, color: null }, ...c.vendors.filter((v) => !v.missing.length).map((v) => ({ key: v.vendorId, label: `All from ${v.vendorName}`, paise: v.totalPaise, color: color(v.vendorId) }))]} />
      )}

      <div className="sheet compare" style={{ "--n": quotes.length } as object}>
        <table>
          <colgroup><col className="first" />{quotes.map((q) => <col key={q.vendorId} />)}</colgroup>
          <thead>
            <tr>
              <th className="stub"><span className="small soft">{done ? "What each vendor quoted, GST included" : "Tap a price to choose who supplies it. GST included."}</span></th>
              {quotes.map((q, n) => (
                <th key={q.vendorId} style={paperVar(color(q.vendorId))}>
                  <div className="copy">
                    <motion.span className="copy-paper" layoutId={`sheet-${q.vendorId}`} transition={{ type: "spring", stiffness: 170, damping: 24, delay: n * 0.05 }} />
                    <motion.span className="copy-text" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 + n * 0.06 }}>
                      <strong>{q.vendorName}</strong>
                      {view.vendors[color(q.vendorId)]?.enteredBy && <span className="small" style={{ display: "block" }}>Entered by {view.vendors[color(q.vendorId)].enteredBy} from their own quote</span>}
                      <span className="small" style={{ fontWeight: 440 }}>{q.note || "No note"}</span>
                    </motion.span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.items.map((i, row) => (
              <motion.tr key={i.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + row * 0.07 }} role={done ? undefined : "radiogroup"} aria-label={done ? undefined : `Vendor for ${i.name}`}>
                <th className="stub" scope="row"><b style={{ fontWeight: 620 }}>{i.name}</b><br /><span className="small soft" style={{ fontWeight: 420 }}>{quantity(i.qtyMilli)} {i.unit}</span></th>
                {quotes.map((q) => {
                  const total = c.cells[i.id][q.vendorId];
                  const line = q.lines.find((l) => l.itemId === i.id);
                  if (total == null) return <td key={q.vendorId}><div className="pick soft small">Can't supply this{q.remarks[i.id] ? `: ${q.remarks[i.id]}` : ""}</div></td>;
                  const lowest = c.lowest[i.id].includes(q.vendorId) && Object.keys(c.cells[i.id]).length > 1;
                  const body = <><b>{rupeesRounded(total)}</b><span className="small">{rupees(line!.unitPaise)} each{line!.gstBp ? ` + ${line!.gstBp / 100}%` : ""}</span>{lowest && <span className="small low">Lowest</span>}{q.remarks[i.id] && <span className="small" style={{ color: "var(--warn)" }}>{q.remarks[i.id]}</span>}</>;
                  const on = picks[i.id] === q.vendorId;
                  return (
                    <td key={q.vendorId} style={paperVar(color(q.vendorId))}>
                      {done ? <div className="pick" aria-checked={on} role="img" aria-label={`${on ? "Awarded, " : ""}${rupeesRounded(total)}`}>{body}</div>
                        : <button className="pick" role="radio" aria-checked={on} onClick={() => setPicks((p) => { const next = { ...p }; if (on) delete next[i.id]; else next[i.id] = q.vendorId; return next; })}>{body}</button>}
                    </td>
                  );
                })}
              </motion.tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td className="stub">Delivery charge</td>{c.vendors.map((v) => <td key={v.vendorId}><div>{v.deliveryChargePaise ? rupees(v.deliveryChargePaise) : "Free"}</div></td>)}</tr>
            <tr><td className="stub">Arrives in{view.deliverBy && <><br /><span className="small soft">Needed by {day(view.deliverBy)}</span></>}</td>{c.vendors.map((v) => <td key={v.vendorId}><div>{v.deliveryDays} {v.deliveryDays === 1 ? "day" : "days"}{v.late && <><br /><span className="small bad">Misses your date</span></>}</div></td>)}</tr>
            <tr><td className="stub">Full quote</td>{c.vendors.map((v) => <td key={v.vendorId}><div>{rupeesRounded(v.totalPaise)}{v.missing.length > 0 && <><br /><span className="small" style={{ color: "var(--warn)", fontWeight: 520 }}>{v.missing.length} {v.missing.length === 1 ? "item" : "items"} not priced</span></>}</div></td>)}</tr>
          </tfoot>
        </table>
      </div>

      {!done && (
        <div className="decide">
          <div>
            <Amount paise={plan.totalPaise} />
            <p className="small soft names">{names.length ? `${names.join(", ")}. GST and delivery included.` : "Tap a price above to start."}{plan.unfilled.length ? ` ${plan.unfilled.length} ${plan.unfilled.length === 1 ? "item" : "items"} left out.` : ""}</p>
          </div>
          <div className="row" style={{ gap: "1.25rem" }}>
            <span className="small facts-r" style={{ textAlign: "right" }}>
              {overBudget != null && plan.totalPaise > 0 && <span style={{ display: "block", color: overBudget > 0 ? "var(--pink)" : "var(--mint)", fontWeight: 600 }}>{rupeesRounded(Math.abs(overBudget))} {overBudget > 0 ? "over" : "under"} budget</span>}
              {late.length > 0 && <span style={{ display: "block", color: "var(--gold)" }}>{late.map((v) => v.vendorName).join(", ")} will be late</span>}
            </span>
            <button className="btn" disabled={busy || !names.length} onClick={() => box.current?.showModal()}>Award order</button>
          </div>
        </div>
      )}

      <dialog ref={box} aria-labelledby="award-h">
        <h2 id="award-h">Award {rupeesRounded(plan.totalPaise)}?</h2>
        <p style={{ margin: ".6rem 0 1rem" }}>This goes to {listNames(names)}. Winning vendors will see which items they won, and the others will see they weren't chosen. It can't be undone.</p>
        {late.length > 0 && <p className="note warn" style={{ marginBottom: "1rem" }}>{listNames(late.map((v) => v.vendorName))} can't deliver by {day(view.deliverBy)}.</p>}
        <label className="field" style={{ marginBottom: "1.25rem" }}>
          <span>{extra > 0 ? `Why pay ${rupeesRounded(extra)} more than the cheapest option?` : "Reason, for the record (optional)"}</span>
          <textarea className="input" rows={3} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
        </label>
        {view.recommendation && !reason && view.recommendationPicks && same(view.recommendationPicks, picks) && <button className="link small" style={{ marginBottom: "1rem" }} onClick={() => setReason(view.recommendation!)}>Use Claude's reasoning</button>}
        <div className="row">
          <button className="btn yes" disabled={busy || (extra > 0 && reason.trim().length < 5)} onClick={async () => { box.current?.close(); await run(() => awardRequest(view.id, picks, reason), "Order awarded"); }}>Award order</button>
          <button className="btn quiet" onClick={() => box.current?.close()}>Not yet</button>
        </div>
      </dialog>
    </div>
  );
}
