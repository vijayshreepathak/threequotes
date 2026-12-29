"use client";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type ClipboardEvent } from "react";
import { publishRequest, saveDraft } from "@/app/actions";
import { fromLocalInput, toLocalInput } from "@/lib/format";
import { parsePastedItems } from "@/lib/paste";
import type { RequestView } from "@/lib/types";
import { paper } from "./marks";
import type { DeskProps } from "./request-desk";

interface Line { key: string; id?: string; name: string; spec: string; qty: string; unit: string }
interface Form { title: string; brief: string; deliverTo: string; deliverBy: string; paymentTerms: string; budget: string; closesAt: string; items: Line[] }

const toForm = (v: RequestView): Form => ({
  title: v.title, brief: v.brief, deliverTo: v.deliverTo, deliverBy: v.deliverBy ?? "", paymentTerms: v.paymentTerms,
  budget: v.budgetPaise == null ? "" : (v.budgetPaise / 100).toLocaleString("en-IN"), closesAt: toLocalInput(v.closesAt),
  items: v.items.map((i) => ({ key: i.id, id: i.id, name: i.name, spec: i.spec, qty: String(i.qtyMilli / 1000), unit: i.unit })),
});
/** People paste "1,20,000" and "₹ 500". */
export const toNumber = (s: string) => { const n = Number(s.replace(/[,\s₹]/g, "")); return s.trim() && Number.isFinite(n) ? n : null; };
const lineSignature = (l: Line) => [l.name, l.spec, l.qty, l.unit].join("\u0000");

/** What the draft says, ignoring version and vendors. Adding a vendor bumps the version but isn't an edit to argue about. */
const signature = (f: Form) => JSON.stringify([f.title, f.brief, f.deliverTo, f.deliverBy, f.paymentTerms, f.budget, f.closesAt, f.items.map(lineSignature)]);

function problems(f: Form): Record<string, string> {
  const bad: Record<string, string> = {};
  if (!f.title.trim()) bad.title = "Give the request a title.";
  if (f.budget.trim() && !(toNumber(f.budget)! > 0)) bad.budget = "Enter an amount, or leave it empty.";
  if (!f.closesAt) bad.closesAt = "Pick when quoting ends.";
  for (const l of f.items) {
    if (!l.name.trim()) bad[`name-${l.key}`] = "Name this item.";
    const q = toNumber(l.qty);
    if (!(q! > 0)) bad[`qty-${l.key}`] = "Enter a quantity.";
  }
  return bad;
}

export function DraftSheet({ view, run, busy, say, onPublished }: DeskProps & { onPublished: () => void }) {
  const [form, setForm] = useState(() => toForm(view));
  const [saving, setSaving] = useState<"saved" | "typing" | "saving" | "failed">("saved");
  const [clash, setClash] = useState<RequestView | null>(null);
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [tried, setTried] = useState(false);

  // Refs, because saves outlive renders: `now` is what's typed, `dirty` counts edits, `base` is the version we edited from.
  const now = useRef(form), dirty = useRef(0), base = useRef(view.version), inFlight = useRef<Promise<boolean> | null>(null), clashed = useRef(false), saved = useRef(signature(form));
  now.current = form;
  const bad = problems(form);

  const edit = (patch: Partial<Form>) => { dirty.current++; setSaving("typing"); setForm((f) => ({ ...f, ...patch })); };
  const editLine = (key: string, patch: Partial<Line>) => edit({ items: form.items.map((l) => (l.key === key ? { ...l, ...patch } : l)) });

  const adopt = useCallback((v: RequestView, mark: boolean) => {
    const next = toForm(v);
    if (mark) {
      const before = new Map(now.current.items.map((l) => [l.id, lineSignature(l)]));
      setChanged(new Set(next.items.filter((l) => before.get(l.id) !== lineSignature(l)).map((l) => l.key)));
    }
    base.current = v.version; clashed.current = false; saved.current = signature(next);
    setForm(next); setClash(null); setSaving("saved");
  }, []);

  /** One save at a time. If someone types during a save, another follows straight after. */
  const flush = useCallback(async (): Promise<boolean> => {
    if (inFlight.current) await inFlight.current;
    if (clashed.current) return false;
    if (!dirty.current) return true;
    if (Object.keys(problems(now.current)).length) return false;
    const work = (async () => {
      const f = now.current, edits = dirty.current;
      setSaving("saving");
      const r = await saveDraft(view.id, {
        title: f.title, brief: f.brief, deliverTo: f.deliverTo, deliverBy: f.deliverBy || null, paymentTerms: f.paymentTerms, budgetRupees: toNumber(f.budget),
        // Unchanged times aren't resent, so an old draft can still be edited.
        closesAt: fromLocalInput(f.closesAt).getTime() !== fromLocalInput(toLocalInput(view.closesAt)).getTime() ? fromLocalInput(f.closesAt).toISOString() : undefined,
        items: f.items.map((l) => ({ id: l.id, name: l.name, spec: l.spec, quantity: toNumber(l.qty)!, unit: l.unit })),
      }, base.current).catch(() => ({ ok: false as const, message: "You seem to be offline. We'll keep trying.", code: "offline" }));
      if (!r.ok) {
        setSaving("failed");
        if (r.code === "conflict") {
          const res = await fetch(`/api/requests/${view.id}?seen=`).then((x) => x.json()).catch(() => null);
          if (res?.view && signature(toForm(res.view)) === saved.current) { base.current = res.view.version; setSaving("typing"); }
          else if (res?.view) { clashed.current = true; setClash(res.view); }
        } else say(r.message, true);
        return false;
      }
      base.current = r.data.version;
      saved.current = signature(toForm(r.data));
      dirty.current -= edits;
      // New lines now have ids. Match by position, which is safe because the server keeps our order.
      setForm((cur) => ({ ...cur, items: cur.items.map((l) => { const at = f.items.findIndex((x) => x.key === l.key); return at >= 0 && !l.id ? { ...l, id: r.data.items[at]?.id } : l; }) }));
      if (!dirty.current) setSaving("saved");
      return true;
    })();
    inFlight.current = work;
    const ok = await work.finally(() => { inFlight.current = null; });
    return ok && dirty.current ? flush() : ok;
  }, [say, view.id, view.closesAt]);

  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(() => void flush(), saving === "failed" ? 4000 : 700);
    return () => clearTimeout(t);
  }, [form, flush, saving]);

  // Claude (or a teammate) saved a newer version. Take it if nothing is half-typed, otherwise let the person choose.
  useEffect(() => {
    if (view.version <= base.current || inFlight.current) return;
    if (signature(toForm(view)) === saved.current) { base.current = view.version; return; }
    if (dirty.current) { clashed.current = true; setClash(view); return; }
    adopt(view, true);
    if (view.events[0]?.actor === "Claude") say("Claude just updated this draft");
  }, [view, adopt, say]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  async function publish() {
    setTried(true);
    if (Object.keys(problems(now.current)).length) return say("Fix the fields marked in red first.", true);
    if (!(await flush())) return;
    if (await run(() => publishRequest(view.id), "Published. Now send each vendor their link.")) onPublished();
  }

  /** A list copied from Excel or a message lands as rows, starting at the line it was pasted into. */
  function paste(e: ClipboardEvent, at: number) {
    const found = parsePastedItems(e.clipboardData.getData("text/plain"));
    if (!found) return;
    e.preventDefault();
    const rows: Line[] = found.map((x) => ({ key: crypto.randomUUID(), ...x }));
    const target = form.items[at], keep = target && (target.name.trim() || target.spec.trim());
    const items = [...form.items.slice(0, keep ? at + 1 : at), ...rows, ...form.items.slice(at + 1)];
    if (items.length > 60) return say("That would be more than 60 items. Split it into two requests.", true);
    edit({ items });
    setChanged(new Set(rows.map((r) => r.key)));
    say(`${rows.length} ${rows.length === 1 ? "item" : "items"} pasted`);
  }

  function remove(line: Line, at: number) {
    edit({ items: form.items.filter((x) => x.key !== line.key) });
    // The id goes too: by the time someone presses Undo, the server has already dropped the old row.
    say(`${line.name || "Item"} removed`, false, { label: "Undo", run: () => { dirty.current++; setSaving("typing"); setForm((f) => ({ ...f, items: [...f.items.slice(0, at), { ...line, key: crypto.randomUUID(), id: undefined }, ...f.items.slice(at)] })); } });
  }

  const show = (key: string) => (tried || saving === "typing" || saving === "failed" ? bad[key] : undefined);
  const missing = [!form.items.length && "an item", !view.vendors.length && "a vendor"].filter(Boolean).join(" and ");

  return (
    <div className="pad">
      <AnimatePresence>
        {view.vendors.slice(0, 5).map((v, n) => <motion.i key={v.id} aria-hidden="true" className="pad-copy" style={{ background: paper(n), zIndex: -1 - n }} initial={{ x: 0, y: 0 }} animate={{ x: (n + 1) * 5, y: (n + 1) * 5 }} exit={{ x: 0, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 22 }} />)}
      </AnimatePresence>
    <section className="sheet form" aria-label="Draft request">
      {clash && (
        <div className="note warn between" role="alert" style={{ marginBottom: "1.25rem" }}>
          <span>{clash.events[0]?.actor ?? "Someone"} changed this draft while you were typing.</span>
          <span className="row">
            <button className="btn quiet sm" onClick={() => { dirty.current = 0; adopt(clash, true); }}>Use their version</button>
            <button className="btn sm" onClick={() => {
              // Lines they added or removed no longer match ours, so ours are saved as they stand on screen.
              const ids = new Set(clash.items.map((i) => i.id));
              setForm((f) => ({ ...f, items: f.items.map((l) => (l.id && !ids.has(l.id) ? { ...l, id: undefined } : l)) }));
              base.current = clash.version; clashed.current = false; dirty.current++; setClash(null); setSaving("typing");
            }}>Keep mine</button>
          </span>
        </div>
      )}
      <div className="between small soft" style={{ marginBottom: ".5rem" }}>
        <span>{view.createdBy === "Claude" ? "Claude drafted this from your chat. Check it, change anything, then publish." : "Fill this in, then publish it to your vendors."}</span>
        <span aria-live="polite">{saving === "saved" ? "Saved" : saving === "saving" ? "Saving" : saving === "failed" ? "Not saved yet" : Object.keys(bad).length ? "Fix the red fields to save" : "Saving"}</span>
      </div>
      <textarea className="title-input" rows={1} aria-label="Title" value={form.title} maxLength={140} aria-invalid={!!show("title")} onFocus={(e) => { if (form.title === "Untitled request") e.target.select(); }} onChange={(e) => edit({ title: e.target.value.replace(/\n/g, " ") })} />
      {show("title") && <p className="bad">{show("title")}</p>}

      <div className="facts">
        <label className="field wide"><span>What vendors read first</span><textarea className="input" rows={3} style={{ fieldSizing: "content" } as object} value={form.brief} maxLength={4000} onChange={(e) => edit({ brief: e.target.value })} /></label>
        <label className="field wide"><span>Deliver to</span><input className="input" value={form.deliverTo} maxLength={300} onChange={(e) => edit({ deliverTo: e.target.value })} /></label>
        <label className="field"><span>Deliver by</span><input className="input" type="date" value={form.deliverBy} onChange={(e) => edit({ deliverBy: e.target.value })} /></label>
        <label className="field"><span>Quotes close, IST</span><input className="input" type="datetime-local" value={form.closesAt} aria-invalid={!!show("closesAt")} onChange={(e) => edit({ closesAt: e.target.value })} />{show("closesAt") && <em className="bad">{show("closesAt")}</em>}</label>
        <label className="field"><span>Budget, hidden from vendors</span><span className="money"><input className="input" inputMode="decimal" value={form.budget} aria-invalid={!!show("budget")} onChange={(e) => edit({ budget: e.target.value })} /></span>{show("budget") && <em className="bad">{show("budget")}</em>}</label>
        <label className="field wide"><span>Payment terms</span><input className="input" value={form.paymentTerms} maxLength={300} onChange={(e) => edit({ paymentTerms: e.target.value })} /></label>
      </div>

      <table className="lines">
        <thead><tr><th>Item and specification</th><th className="num" style={{ width: "6.5rem" }}>Quantity</th><th style={{ width: "6rem" }}>Unit</th><th style={{ width: "2.25rem" }}><span className="sr">Remove</span></th></tr></thead>
        <tbody>
          {form.items.map((l, n) => (
            <tr key={l.key} className={changed.has(l.key) ? "changed" : ""}>
              <td className="what">
                <textarea className="cell name" rows={1} aria-label={`Item ${n + 1} name`} placeholder="Item name" value={l.name} maxLength={160} aria-invalid={!!show(`name-${l.key}`)} onPaste={(e) => paste(e, n)} onChange={(e) => editLine(l.key, { name: e.target.value.replace(/\n/g, " ") })} />
                <textarea className="cell small soft" rows={1} aria-label={`Item ${n + 1} specification`} placeholder="Size, material, warranty" value={l.spec} maxLength={1200} onChange={(e) => editLine(l.key, { spec: e.target.value })} />
              </td>
              <td><input className="cell num" inputMode="decimal" aria-label={`Item ${n + 1} quantity`} value={l.qty} aria-invalid={!!show(`qty-${l.key}`)} onChange={(e) => editLine(l.key, { qty: e.target.value })} /></td>
              <td><input className="cell" style={{ marginLeft: 0 }} aria-label={`Item ${n + 1} unit`} value={l.unit} maxLength={24} onChange={(e) => editLine(l.key, { unit: e.target.value })} /></td>
              <td><button className="x" aria-label={`Remove ${l.name || `item ${n + 1}`}`} onClick={() => remove(l, n)}>×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="between" style={{ marginTop: "1rem" }}>
        <button className="btn quiet sm" onClick={() => edit({ items: [...form.items, { key: crypto.randomUUID(), name: "", spec: "", qty: "1", unit: "nos" }] })}>Add item</button>
        <div className="row">
          {missing && <span className="small soft">Add {missing} to publish</span>}
          <button className="btn" disabled={busy || !!missing || !!clash} onClick={publish}>Publish to {view.vendors.length || ""} {view.vendors.length === 1 ? "vendor" : "vendors"}</button>
        </div>
      </div>
      <p className="small soft" style={{ marginTop: "1rem" }}>Have the list in Excel or WhatsApp? Copy it and paste into an item's name.</p>
    </section>
    </div>
  );
}
