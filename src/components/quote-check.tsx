"use client";
import { useMemo, useRef, useState } from "react";
import { discardEntry, enterQuote } from "@/app/actions";
import { lineTotal } from "@/lib/compare";
import { quantity, rupeesRounded, possessive } from "@/lib/format";
import type { Vendor } from "@/lib/types";
import { toNumber } from "./draft-sheet";
import { paperVar } from "./marks";
import type { DeskProps } from "./request-desk";

interface Line { unit: string; gst: number; remark: string }

/**
 * For vendors who ignore the link and send a photo or PDF. Claude reads it and fills this in, or a person types it.
 * Either way someone compares it with the vendor's page before it is sealed.
 */
export function QuoteCheck({ vendor, view, run, busy, n }: DeskProps & { vendor: Vendor; n: number }) {
  const box = useRef<HTMLDialogElement>(null);
  const entry = vendor.entry;
  const start = () => ({
    days: entry ? String(entry.deliveryDays) : "", delivery: entry?.deliveryChargeRupees ? String(entry.deliveryChargeRupees) : "", note: entry?.note ?? "",
    lines: Object.fromEntries(view.items.map((i) => { const l = entry?.lines.find((x) => x.itemId === i.id); return [i.id, { unit: l?.unitRupees == null ? "" : String(l.unitRupees), gst: l?.gstBp ?? 1800, remark: l?.remark ?? "" }]; })) as Record<string, Line>,
  });
  const [form, setForm] = useState(start);
  const [error, setError] = useState("");
  const setLine = (id: string, patch: Partial<Line>) => { setError(""); setForm((f) => ({ ...f, lines: { ...f.lines, [id]: { ...f.lines[id], ...patch } } })); };

  const total = useMemo(() => view.items.reduce((sum, i) => { const l = form.lines[i.id], p = toNumber(l?.unit ?? ""); return p && p > 0 ? sum + lineTotal(i.qtyMilli, Math.round(p * 100), l.gst) : sum; }, Math.round((toNumber(form.delivery) ?? 0) * 100)), [form, view.items]);
  const blank = view.items.filter((i) => !form.lines[i.id]?.unit.trim());

  async function seal() {
    const wrong = view.items.find((i) => { const u = form.lines[i.id].unit; return u.trim() && !(toNumber(u)! > 0); });
    if (wrong) return setError(`Check the price for ${wrong.name}.`);
    if (blank.length === view.items.length) return setError("Enter at least one price.");
    const days = toNumber(form.days), delivery = form.delivery.trim() ? toNumber(form.delivery) : 0;
    if (days == null || days < 0 || !Number.isInteger(days)) return setError("Enter how many days they need to deliver.");
    if (delivery == null || delivery < 0) return setError("Check the delivery charge.");
    const done = await run(() => enterQuote(view.id, vendor.id, {
      deliveryDays: days, deliveryChargeRupees: delivery, note: form.note,
      lines: view.items.map((i) => ({ itemId: i.id, unitRupees: toNumber(form.lines[i.id].unit), gstBp: form.lines[i.id].gst, remark: form.lines[i.id].remark })),
    }), `Quote from ${vendor.name} sealed`);
    if (done) box.current?.close();
  }

  return (
    <>
      {entry
        ? <button className="btn sm canary" style={{ whiteSpace: "normal", maxWidth: "100%", height: "auto" }} onClick={() => { setForm(start()); setError(""); box.current?.showModal(); }}>Check {possessive(vendor.name)} quote</button>
        : <button className="link small" onClick={() => { setForm(start()); setError(""); box.current?.showModal(); }} aria-label={`Enter the quote ${vendor.name} sent`}>They sent a photo or PDF</button>}
      <dialog ref={box} className="check-box" aria-labelledby={`check-${vendor.id}`} style={paperVar(n)}>
        <h2 id={`check-${vendor.id}`}>{entry ? `Is this what ${vendor.name} sent?` : `Enter the quote from ${vendor.name}`}</h2>
        <p className="soft" style={{ margin: ".4rem 0 1rem" }}>{entry ? `${entry.by} read this from their page. Compare the two and correct anything that's off.` : "Copy it from their photo or PDF. Or give the file to Claude and ask it to enter the quote for you."}</p>
        <div className="check-lines">
          {view.items.map((i) => {
            const l = form.lines[i.id];
            if (!l) return null;
            const missing = !l.unit.trim();
            return (
              <div key={i.id} className={`check-line ${entry && missing ? "gap" : ""}`}>
                <div><b style={{ fontWeight: 620 }}>{i.name}</b><br /><span className="small soft">{quantity(i.qtyMilli)} {i.unit}{entry && missing ? ". No price found on the page" : l.remark ? `. ${l.remark}` : ""}</span></div>
                <span className="money"><input className="input" inputMode="decimal" aria-label={`Price for one ${i.name}, before GST`} placeholder="Not quoted" value={l.unit} onChange={(e) => setLine(i.id, { unit: e.target.value })} /></span>
                <select className="input" aria-label={`GST for ${i.name}`} value={l.gst} onChange={(e) => setLine(i.id, { gst: Number(e.target.value) })}>{[0, 500, 1800, 4000].map((r) => <option key={r} value={r}>{r / 100}%</option>)}</select>
              </div>
            );
          })}
        </div>
        <div className="facts" style={{ marginTop: ".9rem" }}>
          <label className="field"><span>Days to deliver</span><input className="input" inputMode="numeric" value={form.days} onChange={(e) => { setError(""); setForm({ ...form, days: e.target.value }); }} /></label>
          <label className="field"><span>Delivery charge, tax included</span><span className="money"><input className="input" inputMode="decimal" placeholder="Free" value={form.delivery} onChange={(e) => { setError(""); setForm({ ...form, delivery: e.target.value }); }} /></span></label>
          <label className="field wide"><span>Their note</span><textarea className="input" rows={2} maxLength={2000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
        </div>
        {error && <p className="bad" role="alert" style={{ marginTop: ".7rem" }}>{error}</p>}
        <div className="between" style={{ marginTop: "1.1rem" }}>
          <div><b style={{ fontSize: "1.25rem", fontWeight: 690 }}>{rupeesRounded(total)}</b><p className="small soft">GST and delivery included</p></div>
          <div className="row">
            {entry && <button className="link danger small" disabled={busy} onClick={async () => { if (await run(() => discardEntry(view.id, vendor.id), "Discarded")) box.current?.close(); }}>Discard</button>}
            <button className="btn quiet" onClick={() => box.current?.close()}>Not now</button>
            <button className="btn" disabled={busy} onClick={seal}>Seal this quote</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
