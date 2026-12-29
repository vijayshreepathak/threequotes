"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { askBuyer, confirmOrder, declineQuote, noteView, sendQuote } from "@/app/vendor-actions";
import { lineTotal } from "@/lib/compare";
import { day, moment, quantity, refCode, rupees, rupeesRounded, stamp, timeLeft } from "@/lib/format";
import type { VendorView } from "@/lib/types";
import { toNumber } from "./draft-sheet";
import { Envelope } from "./envelope";
import { Mark } from "./marks";

interface Price { unit: string; gst: number; skip: boolean; remark: string }
interface Draft { prices: Record<string, Price>; days: string; delivery: string; note: string }

const RATES = [[0, "0%"], [500, "5%"], [1800, "18%"], [4000, "40%"]] as const;
const BLANK: Price = { unit: "", gst: 1800, skip: false, remark: "" };

function fromQuote(v: VendorView): Draft {
  const q = v.quote;
  return {
    prices: Object.fromEntries(v.items.map((i) => {
      const l = q?.lines.find((x) => x.itemId === i.id);
      return [i.id, l ? { unit: l.unitPaise == null ? "" : String(l.unitPaise / 100), gst: l.gstBp, skip: l.unitPaise == null, remark: l.remark } : { ...BLANK }];
    })),
    days: q ? String(q.deliveryDays) : "", delivery: q?.deliveryChargePaise ? String(q.deliveryChargePaise / 100) : "", note: q?.note ?? "",
  };
}

export function VendorDesk({ token, initial }: { token: string; initial: VendorView }) {
  const [view, setView] = useState(initial);
  const [editing, setEditing] = useState(!initial.quote);
  const [draft, setDraft] = useState(() => fromQuote(initial));
  const [error, setError] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sealing, setSealing] = useState(false);
  const [now, setNow] = useState(() => new Date(initial.closesAt).getTime() - 1);
  const top = useRef<HTMLElement>(null);
  const storeKey = `tq:${token.slice(0, 10)}`;

  useEffect(() => { void noteView(token); setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, [token]);

  // A half-filled quote survives a closed tab or a phone call. Storage can be blocked, and that's fine.
  useEffect(() => {
    if (initial.quote) return;
    try {
      const kept = JSON.parse(localStorage.getItem(storeKey) ?? "null") as Draft | null;
      if (kept?.prices) setDraft((d) => ({ ...d, ...kept, prices: Object.fromEntries(initial.items.map((i) => [i.id, kept.prices[i.id] ?? d.prices[i.id]])) }));
    } catch { /* start fresh */ }
  }, [initial, storeKey]);
  const update = (patch: Partial<Draft>) => {
    setError("");
    setDraft((d) => { const next = { ...d, ...patch }; try { localStorage.setItem(storeKey, JSON.stringify(next)); } catch { /* not saved locally */ } return next; });
  };
  const setPrice = (id: string, patch: Partial<Price>) => update({ prices: { ...draft.prices, [id]: { ...(draft.prices[id] ?? BLANK), ...patch } } });

  const live = view.status === "open" && new Date(view.closesAt).getTime() > now;
  const { total, priced, bad } = useMemo(() => {
    let total = 0, priced = 0;
    const bad: Record<string, string> = {};
    for (const i of view.items) {
      const p = draft.prices[i.id] ?? BLANK;
      if (p.skip) continue;
      const n = toNumber(p.unit);
      if (n == null || n <= 0) { bad[i.id] = p.unit.trim() ? "Enter a price above zero." : "Add a price, or tick that you can't supply it."; continue; }
      priced++; total += lineTotal(i.qtyMilli, Math.round(n * 100), p.gst);
    }
    const delivery = draft.delivery.trim() ? toNumber(draft.delivery) : 0;
    if (delivery == null || delivery < 0) bad.delivery = "Enter an amount, or leave it empty if it's free."; else total += Math.round(delivery * 100);
    const days = toNumber(draft.days);
    if (days == null || days < 0 || days > 365 || !Number.isInteger(days)) bad.days = "Enter a whole number of days.";
    return { total, priced, bad };
  }, [draft, view.items]);

  async function send() {
    setTried(true);
    const first = Object.keys(bad)[0];
    if (first) { document.getElementById(`f-${first}`)?.focus(); return setError(bad[first]); }
    if (!priced) return setError("Price at least one item, or decline the request.");
    setBusy(true); setError("");
    const r = await sendQuote(token, {
      deliveryDays: toNumber(draft.days)!, deliveryChargeRupees: draft.delivery.trim() ? toNumber(draft.delivery)! : 0, note: draft.note,
      lines: view.items.map((i) => { const p = draft.prices[i.id] ?? BLANK; return { itemId: i.id, unitRupees: p.skip ? null : toNumber(p.unit), gstBp: p.gst, remark: p.remark }; }),
    }).catch(() => ({ ok: false as const, message: "You seem to be offline. Your prices are still here, so try again.", code: "offline" }));
    setBusy(false);
    if (!r.ok) return setError(r.message);
    try { localStorage.removeItem(storeKey); } catch { /* nothing to clear */ }
    setView(r.data); setDraft(fromQuote(r.data)); setTried(false); setEditing(false); setSealing(true);
    top.current?.scrollIntoView({ block: "start" });
    setTimeout(() => setSealing(false), 900);
  }

  const wonItems = view.items.filter((i) => view.won?.includes(i.id));
  const err = (id: string) => (tried ? bad[id] : undefined);

  return (
    <>
    <header className="carbon vendor-top" ref={top}><div>
      <p className="brand"><Mark />Threequotes</p>
      <p className="vendor-hi">{view.won ? (wonItems.length ? `${view.buyer} has an order for you` : `Thank you for quoting, ${view.vendorName}`) : view.status === "open" && live && !view.quote ? `${view.buyer} would like your price` : `Your page with ${view.buyer}`}</p>
      {view.status === "open" && <p suppressHydrationWarning>{live ? <><b>{timeLeft(view.closesAt, now)}</b>, on {moment(view.closesAt)}</> : "Bidding has closed."}</p>}
    </div></header>
    <main className="vendor">

      <AnimatePresence mode="wait" initial={false}>
        {view.quote && !editing && (
          <motion.section key="sealed" className="sheet" style={{ marginBottom: "1.25rem" }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="sealed">
              <div style={{ paddingTop: "1.2rem", maxWidth: "11rem" }}><Envelope color={0} open={sealing}><strong>{rupeesRounded(total)}</strong></Envelope></div>
              <div style={{ display: "grid", gap: ".5rem", justifyItems: "start" }}>
                <h2>{view.won ? (wonItems.length ? "You got the order" : "This one went to another vendor") : view.status === "cancelled" ? "The buyer cancelled this request" : "Your quote is sealed"}</h2>
                <p className="soft">{view.won ? (wonItems.length ? `${view.buyer} chose you for ${wonItems.map((i) => i.name).join(", ")}. ` : `Thank you for quoting. ${view.buyer} has your details for next time.`)
                  : view.status === "cancelled" ? "You don't need to do anything else."
                  : live ? `${view.buyer} can see that you quoted, but not your prices. They open every quote together after ${moment(view.closesAt)}.` : "Bidding has closed. You'll see the result on this page."}</p>
                {view.quote.enteredByBuyer && <p className="small">{view.buyer} typed this in from the quote you sent them. {live ? "If anything is wrong, change it here." : ""}</p>}
                <p className="small">{rupeesRounded(total)} with GST and delivery, sent {stamp(view.quote.submittedAt)}{view.quote.revision > 1 ? `, version ${view.quote.revision}` : ""}</p>
                {live && <button className="btn quiet sm" onClick={() => setEditing(true)}>Change my prices</button>}
                {view.order && <Order view={view} token={token} onDone={setView} />}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <section className="sheet">
        <h1>{view.status === "draft" ? `${view.buyer} is updating this request` : view.title}</h1>
        <p className="soft" style={{ marginTop: ".4rem" }}>{view.status === "draft" ? "Check back on this same link in a while." : `For ${view.vendorName}. Reference ${refCode(view.ref)}.`}</p>
        {!view.quote && view.status === "closed" && <p className="note warn" style={{ marginTop: "1rem" }}>Bidding closed on {moment(view.closesAt)}. If you still want to quote, call the buyer and ask for more time.</p>}
        {!view.quote && view.status === "cancelled" && <p className="note no" style={{ marginTop: "1rem" }}>The buyer cancelled this request.</p>}
        {!view.quote && view.status === "awarded" && <p className="note warn" style={{ marginTop: "1rem" }}>This order has already been placed.</p>}
        {view.brief && <p style={{ marginTop: "1rem", whiteSpace: "pre-line" }}>{view.brief}</p>}
        {view.status !== "draft" && (
          <dl className="facts">
            {view.deliverTo && <div className="wide"><dt>Deliver to</dt><dd>{view.deliverTo}</dd></div>}
            {view.deliverBy && <div><dt>Needed by</dt><dd>{day(view.deliverBy)}</dd></div>}
            {view.paymentTerms && <div><dt>Payment</dt><dd>{view.paymentTerms}</dd></div>}
          </dl>
        )}

        <div style={{ marginTop: "1.5rem" }}>
          {view.items.map((i) => {
            const p = draft.prices[i.id] ?? BLANK;
            const n = toNumber(p.unit);
            return (
              <div key={i.id} className="vitem">
                <div className="between" style={{ alignItems: "start", flexWrap: "nowrap" }}>
                  <div><h3>{i.name}</h3>{i.spec && <p className="small soft" style={{ marginTop: ".2rem" }}>{i.spec}</p>}</div>
                  <b style={{ fontWeight: 640, whiteSpace: "nowrap" }}>{quantity(i.qtyMilli)} {i.unit}</b>
                </div>
                {live && editing ? (
                  <>
                    {!p.skip && (
                      <div className="price">
                        <label className="field"><span>Price for one, before GST</span><span className="money"><input id={`f-${i.id}`} className="input" inputMode="decimal" autoComplete="off" value={p.unit} aria-invalid={!!err(i.id)} onChange={(e) => setPrice(i.id, { unit: e.target.value })} /></span></label>
                        <label className="field"><span>GST</span><select className="input" value={p.gst} onChange={(e) => setPrice(i.id, { gst: Number(e.target.value) })}>{RATES.map(([bp, label]) => <option key={bp} value={bp}>{label}</option>)}</select></label>
                      </div>
                    )}
                    {err(i.id) && <p className="bad">{err(i.id)}</p>}
                    <div className="between">
                      <label className="check"><input type="checkbox" checked={p.skip} onChange={(e) => setPrice(i.id, { skip: e.target.checked })} />I can't supply this</label>
                      {!p.skip && n != null && n > 0 && <span className="small">{rupeesRounded(lineTotal(i.qtyMilli, Math.round(n * 100), p.gst))} with GST</span>}
                    </div>
                    <input className="input" aria-label={`Remark about ${i.name}`} placeholder={p.skip ? "Suggest something else (optional)" : "Different from the spec? Say how"} maxLength={400} value={p.remark} onChange={(e) => setPrice(i.id, { remark: e.target.value })} />
                  </>
                ) : view.quote && <p className="between"><span className="small soft">{p.skip ? "You can't supply this" : `${rupees(Math.round((n ?? 0) * 100))} each + ${p.gst / 100}% GST`}{p.remark ? `. ${p.remark}` : ""}</span>{!p.skip && n != null && <b style={{ fontWeight: 620 }}>{rupeesRounded(lineTotal(i.qtyMilli, Math.round(n * 100), p.gst))}</b>}</p>}
              </div>
            );
          })}
        </div>

        {live && editing && (
          <div className="vitem">
            <div className="price" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <label className="field"><span>Days to deliver after the order</span><input id="f-days" className="input" inputMode="numeric" value={draft.days} aria-invalid={!!err("days")} onChange={(e) => update({ days: e.target.value })} />{err("days") && <em className="bad">{err("days")}</em>}</label>
              <label className="field"><span>Delivery charge, tax included</span><span className="money"><input id="f-delivery" className="input" inputMode="decimal" placeholder="Free" value={draft.delivery} aria-invalid={!!err("delivery")} onChange={(e) => update({ delivery: e.target.value })} /></span>{err("delivery") && <em className="bad">{err("delivery")}</em>}</label>
            </div>
            <label className="field"><span>Note to the buyer (optional)</span><textarea className="input" rows={2} maxLength={2000} placeholder="Warranty, stock, how long prices hold" value={draft.note} onChange={(e) => update({ note: e.target.value })} /></label>
          </div>
        )}
      </section>

      {(live || view.questions.length > 0) && view.status !== "draft" && <Ask view={view} live={live} token={token} onDone={setView} />}
      {live && !view.quote && <Decline view={view} token={token} onDone={(v) => { setView(v); }} />}

      {view.quote && !editing && <p className="small soft" style={{ marginTop: "1.5rem" }}>Buying something for your own business? <a href="/signup" target="_blank" rel="noopener">Collect quotes with Threequotes</a>, free during the beta.</p>}

      {live && editing && (
        <div className="send">
          <div>
            <div style={{ minWidth: 0 }}>{error ? <span style={{ color: "var(--pink)", fontWeight: 560 }} role="alert">{error}</span> : <><b>{rupeesRounded(total)}</b><span className="small soft">{priced} of {view.items.length} priced, GST included</span></>}</div>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              {view.quote && <button className="link small" style={{ color: "#fff" }} onClick={() => { setDraft(fromQuote(view)); setEditing(false); setError(""); }}>Keep old</button>}
              <button className="btn" disabled={busy} onClick={send}>{busy ? "Sealing" : view.quote ? "Seal new prices" : "Seal and send"}</button>
            </div>
          </div>
        </div>
      )}
    </main>
    </>
  );
}

function Order({ view, token, onDone }: { view: VendorView; token: string; onDone: (v: VendorView) => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const order = view.order!;
  return (
    <div className="slip">
      <p><b style={{ fontWeight: 640 }}>{order.number}</b> for {rupeesRounded(order.totalPaise)}, GST and delivery included</p>
      {order.confirmedAt ? <motion.span className="stamp" initial={{ scale: 2, opacity: 0, rotate: 6 }} animate={{ scale: 1, opacity: 1, rotate: -4 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>Confirmed</motion.span> : (
        <button className="btn yes" disabled={busy} onClick={async () => {
          setBusy(true); setError("");
          const r = await confirmOrder(token).catch(() => null);
          setBusy(false);
          if (r?.ok) onDone(r.data); else setError(r?.message ?? "You seem to be offline. Try again.");
        }}>Confirm this order</button>
      )}
      {error && <p className="bad" role="alert">{error}</p>}
    </div>
  );
}

function Ask({ view, live, token, onDone }: { view: VendorView; live: boolean; token: string; onDone: (v: VendorView) => void }) {
  const [text, setText] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  return (
    <section className="sheet" style={{ marginTop: "1.25rem" }}>
      <h2>Questions</h2>
      <p className="small soft" style={{ marginTop: ".3rem" }}>Answers go to every vendor. Nobody is told who asked.</p>
      {view.questions.map((q) => <div key={q.id} className="ask" style={{ marginTop: ".8rem", paddingBottom: 0 }}><p><b style={{ fontWeight: 620 }}>{q.body}</b></p><p className={q.answer ? "" : "soft"}>{q.answer ?? "Waiting for the buyer."}</p></div>)}
      {live && (
        <form style={{ display: "grid", gap: ".6rem", marginTop: "1rem", justifyItems: "start" }} onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setError("");
          const r = await askBuyer(token, text).catch(() => null);
          setBusy(false);
          if (!r) return setError("You seem to be offline. Try again.");
          if (!r.ok) return setError(r.message);
          setText(""); onDone(r.data);
        }}>
          <textarea className="input" rows={2} aria-label="Your question" placeholder="Is something unclear? Ask here." maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
          {error && <p className="bad" role="alert">{error}</p>}
          <button className="btn quiet sm" disabled={busy || text.trim().length < 3}>Ask the buyer</button>
        </form>
      )}
    </section>
  );
}

function Decline({ view, token, onDone }: { view: VendorView; token: string; onDone: (v: VendorView) => void }) {
  const [asking, setAsking] = useState(false), [reason, setReason] = useState(""), [error, setError] = useState("");
  if (view.declinedAt) return <p className="note" style={{ marginTop: "1.25rem" }}>You've told {view.buyer} that you won't be quoting. Changed your mind? Send your prices before it closes.</p>;
  return (
    <section style={{ marginTop: "1.25rem", display: "grid", gap: ".6rem", justifyItems: "start" }}>
      {!asking ? <button className="link" onClick={() => setAsking(true)}>I can't quote on this</button> : (
        <>
          <label className="field" style={{ width: "100%" }}><span>Reason (optional). It helps the buyer ask better next time.</span><input className="input" value={reason} maxLength={400} onChange={(e) => setReason(e.target.value)} /></label>
          {error && <p className="bad" role="alert">{error}</p>}
          <div className="row"><button className="btn quiet sm" onClick={async () => { const r = await declineQuote(token, reason).catch(() => null); if (r?.ok) onDone(r.data); else setError(r?.message ?? "You seem to be offline. Try again."); }}>Tell the buyer</button><button className="link small" onClick={() => setAsking(false)}>Go back</button></div>
        </>
      )}
    </section>
  );
}
