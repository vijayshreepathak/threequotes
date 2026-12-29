"use client";
import { animate, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { compare, planTotal, type CompareQuote } from "@/lib/compare";
import { rupeesRounded } from "@/lib/format";
import { paperVar } from "./marks";

const ITEMS = [{ id: "chair", name: "Office chair", qtyMilli: 40_000 }, { id: "ped", name: "Pedestal", qtyMilli: 40_000 }, { id: "table", name: "Meeting table", qtyMilli: 2_000 }];
const PRICES: [string, number[]][] = [["Kaveri", [7350, 3620, 26500]], ["Deccan", [6890, 3800, 24800]], ["Nandi", [7200, 3480, 19900]]];

function Money({ paise }: { paise: number }) {
  const node = useRef<HTMLElement>(null), last = useRef(paise);
  useEffect(() => {
    const from = last.current; last.current = paise;
    const run = animate(from, paise, { duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.35, onUpdate: (v) => { if (node.current) node.current.textContent = rupeesRounded(v); } });
    return () => run.stop();
  }, [paise]);
  return <b ref={node}>{rupeesRounded(paise)}</b>;
}

/** Runs the same comparison code as the app, on this page. Drag the delivery charge and watch the answer change. */
export function SplitLab() {
  const [delivery, setDelivery] = useState(22000);
  const { cells, naive, best } = useMemo(() => {
    const quotes: CompareQuote[] = PRICES.map(([name, unit]) => ({
      vendorId: name, vendorName: name, deliveryDays: 7, deliveryChargePaise: delivery * 100,
      lines: ITEMS.map((i, n) => ({ itemId: i.id, unitPaise: unit[n] * 100, gstBp: 1800 })),
    }));
    const c = compare(ITEMS, quotes, new Date(0), null);
    return { cells: c.cells, naive: planTotal(Object.fromEntries(ITEMS.map((i) => [i.id, c.lowest[i.id][0]])), ITEMS, quotes), best: c.bestSplit! };
  }, [delivery]);
  const extra = naive.totalPaise - best.totalPaise;

  return (
    <div className="lab">
      <div className="lab-table" role="table" aria-label="Prices with GST for each item and vendor">
        <div role="row" className="lab-row head"><span role="columnheader">With GST</span>{PRICES.map(([v], n) => <span role="columnheader" key={v} style={paperVar(n)} className="lab-v">{v}</span>)}</div>
        {ITEMS.map((i) => (
          <div role="row" className="lab-row" key={i.id}>
            <span role="rowheader">{i.name}<br /><small>{i.qtyMilli / 1000} nos</small></span>
            {PRICES.map(([v], n) => {
              const on = best.picks[i.id] === v;
              return <span role="cell" key={v} className="lab-cell">{on && <motion.i layoutId={`lab-${i.id}`} className="lab-on" style={paperVar(n)} transition={{ type: "spring", stiffness: 380, damping: 32 }} />}<b>{rupeesRounded(cells[i.id][v])}</b>{on && <span className="sr">, chosen</span>}</span>;
            })}
          </div>
        ))}
      </div>
      <div className="lab-side">
        <label className="lab-slider"><span>Each vendor charges <b>{delivery ? rupeesRounded(delivery * 100) : "nothing"}</b> for delivery</span><input type="range" min={0} max={40000} step={1000} value={delivery} onChange={(e) => setDelivery(Number(e.target.value))} aria-valuetext={`${delivery} rupees`} /></label>
        <dl>
          <div><dt>Lowest price on every line</dt><dd><Money paise={naive.totalPaise} /></dd></div>
          <div className="best"><dt>What Threequotes suggests, {best.vendorIds.length === 1 ? `all from ${best.vendorIds[0]}` : `${best.vendorIds.length} vendors`}</dt><dd><Money paise={best.totalPaise} /></dd></div>
        </dl>
        <p aria-live="polite">{extra > 0 ? <>Picking the lowest price on each line would cost you <b>{rupeesRounded(extra)}</b> more.</> : "With cheap delivery, the obvious answer is also the right one. Drag the slider up to see it break."}</p>
      </div>
    </div>
  );
}
