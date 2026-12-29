"use client";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { refCode, rupeesRounded, stamp, timeLeft } from "@/lib/format";
import { nextAction, stage } from "@/lib/status";
import type { RequestSummary } from "@/lib/types";
import { Stack } from "./marks";

const quotedOf = (r: RequestSummary) => r.vendors.filter((v) => v.quoted).length;
export const actionFor = (r: RequestSummary) => nextAction({ ...r, quoted: quotedOf(r) });

/** Rows slide between groups as requests move along, so a change made by Claude or a vendor is something you notice. */
export function RequestList({ requests, now }: { requests: RequestSummary[]; now: number }) {
  const groups = [
    { title: "Needs you", rows: requests.filter((r) => actionFor(r)) },
    { title: "Waiting for vendors", rows: requests.filter((r) => !actionFor(r) && r.status === "open") },
    { title: "Finished", rows: requests.filter((r) => !actionFor(r) && r.status !== "open") },
  ].filter((g) => g.rows.length);
  return (
    <LayoutGroup>
      {groups.map((g) => (
        <motion.section layout="position" key={g.title} style={{ marginBottom: "1.75rem" }}>
          <h2 className="group">{g.title}</h2>
          <div className="reqs">
            <AnimatePresence initial={false}>
              {g.rows.map((r) => {
                const at = stage({ ...r, quoted: quotedOf(r) }), action = actionFor(r);
                return (
                  <motion.div key={r.id} layoutId={r.id} className="req-slot" initial={{ opacity: 0, y: -34, rotate: -1.2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ type: "spring", stiffness: 300, damping: 30 }}>
                    <Link href={`/app/r/${r.id}`} className={`req ${r.createdBy === "Claude" && r.isNew ? "fresh" : ""}`}>
                      <span className="ref small soft">{refCode(r.ref)}</span>
                      <span className="title"><strong>{r.title}</strong><br /><span className="small soft">{r.itemCount} {r.itemCount === 1 ? "item" : "items"}, {r.createdBy === "Claude" ? "drafted by Claude" : `started by ${r.createdBy}`}</span></span>
                      <span className="pad-c"><Stack vendors={r.vendors} /></span>
                      <span className="when"><span className={`state ${at.tone}`}>{at.label}</span><br /><span className="small soft" suppressHydrationWarning>{r.awardTotalPaise != null ? rupeesRounded(r.awardTotalPaise) : r.status === "open" ? timeLeft(r.closesAt, now) : r.status === "draft" ? "Not sent to vendors" : `Closed ${stamp(r.closesAt)}`}</span></span>
                      <span className="stage-c">{action ? <span className="btn sm">{action}</span> : <span className="link small">View</span>}</span>
                    </Link>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </motion.section>
      ))}
    </LayoutGroup>
  );
}
