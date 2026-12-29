"use client";
import { useEffect, useRef, useState } from "react";
import { closeRequest, extendRequest, unpublishRequest } from "@/app/actions";
import { countdown, fromLocalInput, moment, toLocalInput } from "@/lib/format";
import type { RequestView } from "@/lib/types";
import type { Run } from "./request-desk";

export function Deadline({ view, run, busy, compact = false }: { view: RequestView; run: Run; busy: boolean; compact?: boolean }) {
  const extend = useRef<HTMLDialogElement>(null), close = useRef<HTMLDialogElement>(null);
  const [when, setWhen] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const left = countdown(view.closesAt, now);
  // Every second in the last day, otherwise twice a minute.
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), left.urgent ? 1000 : 30_000); return () => clearInterval(t); }, [left.urgent]);
  const quoted = view.vendors.filter((v) => v.quotedAt).length;
  const silent = view.vendors.filter((v) => !v.quotedAt && !v.declinedAt).length;

  function openExtend() {
    setWhen(toLocalInput(new Date(Math.max(Date.now(), new Date(view.closesAt).getTime()) + 2 * 86400000)));
    extend.current?.showModal();
  }
  return (
    <>
      {compact ? <button className="btn" onClick={openExtend}>Extend deadline</button> : (
        <div className="between">
          <p className="clock"><b className={left.urgent ? "urgent" : ""} suppressHydrationWarning role="timer" aria-label="Time left">{left.text}</b> <span className="soft">left. Quotes close on {moment(view.closesAt)}.</span></p>
          <div className="row">
            {!quoted && <button className="btn quiet sm" disabled={busy} onClick={() => run(() => unpublishRequest(view.id), "Moved back to draft")}>Back to draft</button>}
            <button className="btn quiet sm" onClick={openExtend}>Extend deadline</button>
            {quoted > 0 && <button className="btn sm" onClick={() => close.current?.showModal()}>Close bidding now</button>}
          </div>
        </div>
      )}
      <dialog ref={extend} aria-labelledby="extend-h">
        <h2 id="extend-h">Extend the deadline</h2>
        <label className="field" style={{ margin: "1rem 0 1.25rem" }}><span>New closing time, IST</span><input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
        <div className="row">
          <button className="btn" disabled={!when || busy} onClick={async () => { extend.current?.close(); await run(() => extendRequest(view.id, fromLocalInput(when).toISOString()), "Deadline extended"); }}>Extend deadline</button>
          <button className="btn quiet" onClick={() => extend.current?.close()}>Leave it</button>
        </div>
      </dialog>
      <dialog ref={close} aria-labelledby="close-h">
        <h2 id="close-h">Close bidding now?</h2>
        <p style={{ margin: ".6rem 0 1.25rem" }}>{quoted} {quoted === 1 ? "quote is" : "quotes are"} in.{silent ? ` ${silent} ${silent === 1 ? "vendor hasn't" : "vendors haven't"} replied and will no longer be able to.` : ""}</p>
        <div className="row">
          <button className="btn" disabled={busy} onClick={async () => { close.current?.close(); await run(() => closeRequest(view.id), "Bidding closed"); }}>Close bidding</button>
          <button className="btn quiet" onClick={() => close.current?.close()}>Keep it open</button>
        </div>
      </dialog>
    </>
  );
}
