"use client";
import { useState } from "react";
import { answerVendor } from "@/app/actions";
import type { Question } from "@/lib/types";
import type { DeskProps } from "./request-desk";

export function Questions({ view, run, busy }: DeskProps) {
  if (!view.questions.length) return null;
  return (
    <section className="sheet tray">
      <h2>Vendor questions</h2>
      <p className="soft" style={{ margin: ".3rem 0 1rem" }}>Every vendor sees the answer, without seeing who asked. That keeps the bidding fair.</p>
      {view.questions.map((q) => <Ask key={q.id} q={q} live={view.status === "open"} busy={busy} send={(text) => run(() => answerVendor(view.id, q.id, text), "Answer sent to all vendors")} />)}
    </section>
  );
}

function Ask({ q, live, busy, send }: { q: Question; live: boolean; busy: boolean; send: (text: string) => Promise<unknown> }) {
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? q.suggestedAnswer ?? "";
  return (
    <div className="ask">
      <p><b style={{ fontWeight: 620 }}>{q.body}</b><br /><span className="small soft">Asked by {q.vendorName}</span></p>
      {q.answer ? <p>{q.answer}</p> : live ? (
        <>
          <textarea className="input" rows={2} aria-label="Your answer" placeholder="Write an answer" value={text} onChange={(e) => setTyped(e.target.value)} maxLength={2000} />
          <div className="row">
            <button className="btn sm" disabled={busy || !text.trim()} onClick={() => send(text)}>Send to all vendors</button>
            {q.suggestedAnswer && typed === null && <span className="small soft">Claude wrote this suggestion. Check it before you send.</span>}
          </div>
        </>
      ) : <p className="soft">Not answered before bidding closed.</p>}
    </div>
  );
}
