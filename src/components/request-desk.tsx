"use client";
import { LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cancelRequest, copyRequest, openRequest, type Result } from "@/app/actions";
import { moment, refCode, rupeesRounded, stamp } from "@/lib/format";
import { stage } from "@/lib/status";
import type { PastVendor, RequestView } from "@/lib/types";
import { Comparison } from "./comparison";
import { Copies } from "./copies";
import { DraftSheet } from "./draft-sheet";
import { Envelope } from "./envelope";
import { paper } from "./marks";
import { Deadline } from "./deadline";
import { Orders } from "./orders";
import { Path } from "./path";
import { Questions } from "./questions";
import { SentSheet } from "./sent-sheet";
import { Vendors } from "./vendors";

export type Run = (work: () => Promise<Result<RequestView>>, done?: string) => Promise<RequestView | null>;

export type Say = (text: string, bad?: boolean, action?: { label: string; run: () => void }) => void;
export interface DeskProps { view: RequestView; run: Run; busy: boolean; say: Say }

export function RequestDesk({ initial, origin, buyer, book }: { initial: RequestView; origin: string; buyer: string; book: PastVendor[] }) {
  const [view, setView] = useState(initial);
  const [toast, setToast] = useState<{ text: string; bad?: boolean; action?: { label: string; run: () => void } } | null>(null);
  const [copies, setCopies] = useState(0);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [offline, setOffline] = useState(false);
  const latest = useRef(view);

  const say: Say = useCallback((text, bad = false, action) => setToast({ text, bad, action }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.bad || toast.action ? 6500 : 3200);
    return () => clearTimeout(t);
  }, [toast]);

  /** Replies can land out of order. An older version never replaces a newer one. */
  const accept = useCallback((next: RequestView) => {
    if (next.version < latest.current.version) return;
    latest.current = next;
    setView(next);
  }, []);

  const run: Run = useCallback(async (work, done) => {
    setBusy(true);
    try {
      const r = await work();
      if (!r.ok) { say(r.message, true); return null; }
      accept(r.data);
      if (done) say(done);
      return r.data;
    } catch { say("You seem to be offline. Nothing was changed.", true); return null; } finally { setBusy(false); }
  }, [accept, say]);

  // Quotes and Claude's edits arrive while someone is looking, so keep asking while the tab is visible.
  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (document.hidden) return;
      const v = latest.current;
      const res = await fetch(`/api/requests/${v.id}?seen=${v.version}.${v.status}`).catch(() => null);
      if (stopped) return;
      setOffline(!res);
      if (!res) return;
      if (res.status === 401) return void window.location.reload();
      if (res.status === 404) return void window.location.assign("/app");
      if (!res.ok) return;
      const body = await res.json();
      if (body.view) accept(body.view);
    };
    const timer = setInterval(tick, 2500);
    document.addEventListener("visibilitychange", tick);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [accept]);

  const quoted = view.vendors.filter((v) => v.quotedAt);
  const at = stage({ status: view.status, openedAt: view.openedAt, quoted: quoted.length });

  async function openAll() {
    const next = await run(() => openRequest(view.id));
    if (!next) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setOpening(true);
    setTimeout(() => setOpening(false), calm ? 0 : 2300 + quoted.length * 220);
  }

  const wide = view.status === "awarded" || (!!view.comparison && !opening);
  const props: DeskProps = { view, run, busy, say };
  const endCopies = useCallback(() => setCopies(0), []);
  const publishedNow = () => { if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setCopies(Math.min(view.vendors.length, 8)); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <main className="wrap">
      <div className="desk-head">
        <div className="between">
          <div className="row small"><Link href="/app">All requests</Link><span className="soft">{refCode(view.ref)}</span><span className={`state ${at.tone}`} aria-live="polite">{at.label}</span></div>
          <div className="row">
            {offline && <span className="small bad">Reconnecting</span>}
            <button className="link small" onClick={() => copyRequest(view.id).then((r) => { if (r && !r.ok) say(r.message, true); })}>Copy as new request</button>
            {view.status !== "awarded" && view.status !== "cancelled" && <Cancel view={view} say={say} />}
          </div>
        </div>
        {view.status !== "draft" && <h1>{view.title}</h1>}
        <Path view={view} />
        {view.status === "open" && <Deadline {...props} />}
        {view.status === "cancelled" && <p className="note no">This request was cancelled. Vendors who open their link are told the same.</p>}
      </div>

      <LayoutGroup id="desk">
      <div className={`desk ${wide ? "wide" : ""}`}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1.5rem" }}>
          {view.status === "draft" && <DraftSheet {...props} onPublished={publishedNow} />}

          {(view.status === "open" || (view.status === "closed" && (!view.openedAt || opening))) && (
            <section className="sheet tray" aria-label="Quotes">
              <div className="between">
                <div>
                  <h2>{opening ? "Opening the quotes" : view.status === "open" ? (quoted.length ? `${quoted.length} sealed ${quoted.length === 1 ? "quote" : "quotes"} on your desk` : "Waiting for the first quote") : quoted.length ? "Bidding is over. The quotes are still sealed." : "Nobody sent a quote"}</h2>
                  <p className="soft" style={{ marginTop: ".3rem" }}>{view.status === "open" ? "Prices stay hidden from you, your team and Claude until bidding ends." : opening ? "Full quotes, with GST and delivery." : quoted.length ? `Closed ${stamp(view.closesAt)}. Opening is recorded and can't be undone.` : "Extend the deadline and nudge your vendors, or cancel the request."}</p>
                </div>
                {view.status === "closed" && !opening && (quoted.length ? <button className="btn big" onClick={openAll} disabled={busy}>Open quotes</button> : <Deadline {...props} compact />)}
              </div>
              <div className={`envs ${opening ? "opening" : ""}`}>
                {view.vendors.map((v, n) => (
                  <figure key={v.id}>
                    {v.quotedAt
                      ? <Envelope color={n} open={opening} arrive={new Date(v.quotedAt).getTime() > new Date(initial.vendors.find((x) => x.id === v.id)?.quotedAt ?? 0).getTime()} order={opening ? quoted.indexOf(v) : 0} sheetId={`sheet-${v.id}`} postmark={mark(v.quotedAt)} label={`Sealed quote from ${v.name}`} onRefuse={() => say(view.status === "open" ? `Sealed until bidding ends on ${moment(view.closesAt)}` : "Press Open quotes to open them all together")}><strong style={{ fontWeight: 700, fontSize: "1.25rem", fontStretch: "108%" }}>{rupeesRounded(view.comparison?.vendors.find((x) => x.vendorId === v.id)?.totalPaise ?? 0)}</strong></Envelope>
                      : <div className={`env-slot ${v.entry ? "waiting" : ""}`} style={v.entry ? { background: paper(n) } : undefined}>{v.entry ? <span><b>{v.entry.by} read this quote.</b><br />Check it to seal it.</span> : v.declinedAt ? "Declined" : view.status === "closed" ? "Didn't quote" : v.viewedAt ? "Opened the link, no quote yet" : v.sharedAt ? "Link sent, not opened yet" : "Send this vendor their link"}</div>}
                    <figcaption><strong>{v.name}</strong><span className="small soft">{v.quotedAt ? `Quoted ${stamp(v.quotedAt)}${v.revision > 1 ? `, revised ${v.revision - 1}×` : ""}` : v.declinedAt ? v.declineReason || "No reason given" : ""}</span></figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          {view.comparison && view.quotes && !opening && <Comparison key={view.status} {...props} orders={<Orders {...props} origin={origin} buyer={buyer} />} />}
          {view.status !== "draft" && view.status !== "cancelled" && <Questions {...props} />}
          {view.status !== "draft" && !view.openedAt && <SentSheet view={view} run={run} busy={busy} />}
        </div>

        <aside className={wide ? "" : "side"} style={wide ? { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(18rem, 1fr))", gap: "1.25rem", alignItems: "start" } : undefined}>
          {!wide && <Vendors {...props} origin={origin} buyer={buyer} book={book} />}
          <section className="sheet panel">
            <h3>History</h3>
            <ul className="history">
              {view.events.slice(0, 12).map((e, n) => <li key={`${e.at}${n}`}><span><b style={{ fontWeight: 620 }}>{e.actor}</b> {e.body}</span><time className="soft" dateTime={e.at} suppressHydrationWarning>{stamp(e.at)}</time></li>)}
            </ul>
          </section>
        </aside>
      </div>
      </LayoutGroup>
      {copies > 0 && <Copies count={copies} onDone={endCopies} />}
      <div role="status" aria-live="polite">{toast && <motion.div key={toast.text} className={`toast ${toast.bad ? "no" : ""}`} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 30 }}>{toast.text}{toast.action && <button className="link" onClick={() => { toast.action!.run(); setToast(null); }}>{toast.action.label}</button>}</motion.div>}</div>
    </main>
  );
}

/** "29 Dec, 5:41 pm" split over the two lines of a postmark. */
function mark(at: string) { const [day, time] = stamp(at).split(", "); return { day, time }; }

function Cancel({ view, say }: { view: RequestView; say: Say }) {
  const box = useRef<HTMLDialogElement>(null);
  const draft = view.status === "draft";
  return (
    <>
      <button className="link danger small" onClick={() => box.current?.showModal()}>{draft ? "Delete draft" : "Cancel request"}</button>
      <dialog ref={box} aria-labelledby="cancel-h">
        <h2 id="cancel-h">{draft ? "Delete this draft?" : "Cancel this request?"}</h2>
        <p style={{ margin: ".6rem 0 1.25rem" }}>{draft ? "It hasn't gone to any vendor. This can't be undone." : `Vendors won't be able to quote, and their links will say it was cancelled. It was due to close ${moment(view.closesAt)}.`}</p>
        <div className="row">
          <button className="btn" style={{ background: "var(--no)" }} onClick={async () => { const r = await cancelRequest(view.id); if (r && !r.ok) { box.current?.close(); say(r.message, true); } }}>{draft ? "Delete draft" : "Cancel request"}</button>
          <button className="btn quiet" onClick={() => box.current?.close()}>Keep it</button>
        </div>
      </dialog>
    </>
  );
}

