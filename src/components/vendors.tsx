"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { addVendor, dropVendor, markSent } from "@/app/actions";
import { inviteText, nudgeText } from "@/lib/messages";
import type { PastVendor, RequestView, Vendor } from "@/lib/types";
import { paperVar } from "./marks";
import { QuoteCheck } from "./quote-check";
import type { DeskProps } from "./request-desk";
import { SendButtons } from "./send-buttons";

const BLANK = { name: "", phone: "", email: "" };

function stateOf(v: Vendor, live: boolean) {
  if (v.entry) return `${v.entry.by} read their quote. Check it`;
  if (v.quotedAt) return v.enteredBy ? `Sealed, entered by ${v.enteredBy}` : "Quoted, sealed";
  if (v.declinedAt) return "Declined";
  if (v.viewedAt) return v.nudgedAt ? "Opened the link, reminded" : "Opened the link";
  if (v.sharedAt) return v.nudgedAt ? "Link sent, reminded" : "Link sent";
  return live ? "Link not sent yet" : v.phone ? `+${v.phone}` : v.email || "No contact saved";
}

export function Vendors({ view, run, busy, say, origin, buyer, book }: DeskProps & { origin: string; buyer: string; book: PastVendor[] }) {
  const [form, setForm] = useState(BLANK);
  const live = view.status === "open", editable = live || view.status === "draft";
  const on = new Set(view.vendors.map((v) => v.name.toLowerCase()));
  const known = book.filter((b) => !on.has(b.name.toLowerCase())).slice(0, 3);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (await run(() => addVendor(view.id, form), `${form.name.trim()} added`)) setForm(BLANK);
  }

  return (
    <section className="sheet panel" aria-label="Vendors">
      <div><h3>Vendors</h3>{live && <p className="small soft">Each one gets their own private link. You send it, so it comes from someone they know.</p>}</div>
      {!view.vendors.length && <p className="soft">Add the vendors you'd like prices from. Three is a good number.</p>}
      <ul>
        <AnimatePresence initial={false}>
          {view.vendors.map((v, n) => {
            const link = origin + v.path, remind = !!v.sharedAt;
            const about = { vendor: v.name, buyer, title: view.title, link, closesAt: view.closesAt };
            return (
              <motion.li key={v.id} layout="position" className="vend" initial={{ opacity: 0, x: 26 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 26 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}>
                <span className="tab" data-tab={n} style={paperVar(n)} />
                <div style={{ minWidth: 0, overflowWrap: "anywhere" }}><b style={{ fontWeight: 620 }}>{v.name}</b><span className="small soft contact">{stateOf(v, live)}</span></div>
                {editable && !v.quotedAt ? <button className="link small" disabled={busy} aria-label={`Remove ${v.name}`} onClick={() => run(() => dropVendor(view.id, v.id), `${v.name} removed`)}>Remove</button> : <span />}
                {v.entry && <div className="acts"><QuoteCheck {...{ view, run, busy, say }} vendor={v} n={n} /></div>}
                {live && !v.entry && !v.quotedAt && !v.declinedAt && (
                  <div className="acts">
                    {remind && <span className="small" style={{ width: "100%" }}>Send a reminder:</span>}
                    <SendButtons phone={v.phone} email={v.email} label={v.name} link={link} say={say} subject={`${remind ? "Reminder: r" : "R"}equest for quote, ${view.title}`} text={remind ? nudgeText(about) : inviteText(about)}
                      onSent={() => void run(() => markSent(view.id, v.id, remind ? "nudge" : "link"))} />
                    <QuoteCheck {...{ view, run, busy, say }} vendor={v} n={n} />
                  </div>
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {editable && (
        <div style={{ display: "grid", gap: ".6rem", borderTop: "1px solid var(--rule)", paddingTop: "1rem" }}>
          {known.length > 0 && (
            <div>
              <p className="small soft" style={{ marginBottom: ".4rem" }}>You've asked these before</p>
              <div className="row" style={{ gap: ".4rem" }}>
                {known.map((b) => <button key={b.name} type="button" className="known" disabled={busy} title={`Quoted ${b.quoted} of ${b.invited} times`} onClick={() => run(() => addVendor(view.id, { name: b.name, phone: b.phone, email: b.email }), `${b.name} added`)}>{b.name}</button>)}
              </div>
            </div>
          )}
          <form onSubmit={add} style={{ display: "grid", gap: ".5rem" }}>
            <input className="input" aria-label="Vendor name" placeholder={known.length ? "Or someone new" : "Vendor name"} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} required />
            {form.name && <>
              <input className="input" aria-label="WhatsApp number" type="tel" placeholder="WhatsApp number (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <input className="input" aria-label="Email" type="email" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </>}
            <button className="btn quiet" disabled={busy || !form.name.trim()}>Add vendor</button>
          </form>
        </div>
      )}
    </section>
  );
}
