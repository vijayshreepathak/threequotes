"use client";
import { motion } from "motion/react";
import { listNames, rupeesRounded } from "@/lib/format";
import { paperVar } from "./marks";

export interface BudgetRow { key: string; label: string; paise: number; color: number | null }

/**
 * A dot per option on one scale, tied to the budget line, so over and under are visible at a glance.
 * Every row is labelled with its amount, and the table below holds the same numbers.
 */
export function AgainstBudget({ rows, budget, missing }: { rows: BudgetRow[]; budget: number; missing: string[] }) {
  const all = [...rows.map((r) => r.paise), budget];
  const low = Math.min(...all), high = Math.max(...all), pad = Math.max((high - low) * 0.12, high * 0.01);
  const x = (v: number) => ((v - low + pad) / (high - low + pad * 2)) * 100;
  return (
    <section className="sheet budget" aria-label="Totals against your budget">
      <div className="between"><h3>Totals against your budget of {rupeesRounded(budget)}</h3>{missing.length > 0 && <span className="small soft">{listNames(missing)} left out, because {missing.length > 1 ? "they" : "it"} didn't price everything</span>}</div>
      <div className="budget-rows">
        {rows.map((r) => {
          const gap = r.paise - budget, from = Math.min(x(r.paise), x(budget)), to = Math.max(x(r.paise), x(budget));
          return (
            <div key={r.key} className="budget-row">
              <span className={r.color === null ? "me" : ""}>{r.label}</span>
              <div className="track">
                <motion.i className="limit" initial={false} animate={{ left: `${x(budget)}%` }} transition={{ duration: 0.45, ease: "easeOut" }} />
                <motion.i className="tie" initial={false} animate={{ left: `${from}%`, width: `${to - from}%` }} transition={{ duration: 0.45, ease: "easeOut" }} />
                <motion.i className="dot" style={r.color === null ? { background: "var(--ink)" } : { background: "var(--c)", ...paperVar(r.color) }} initial={false} animate={{ left: `${x(r.paise)}%` }} transition={{ duration: 0.45, ease: "easeOut" }} />
              </div>
              <span className="num"><b>{rupeesRounded(r.paise)}</b><br /><span className="small soft">{gap === 0 ? "On budget" : `${rupeesRounded(Math.abs(gap))} ${gap > 0 ? "over" : "under"}`}</span></span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
