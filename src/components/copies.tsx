"use client";
import { motion } from "motion/react";
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { paper } from "./marks";

interface Box { left: number; top: number; width: number; height: number }

/**
 * Publishing tears the pad apart: one coloured copy per vendor fans out, then each flies to that vendor's
 * tab in the side panel and becomes it. The tab is found on the page, so it lands in the right place on any screen.
 */
export function Copies({ count, onDone }: { count: number; onDone: () => void }) {
  const [boxes, setBoxes] = useState<Box[] | null>(null);
  useLayoutEffect(() => {
    const tabs = [...document.querySelectorAll<HTMLElement>("[data-tab]")].slice(0, count);
    setBoxes(tabs.map((t) => { const r = t.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }));
  }, [count]);
  useEffect(() => { const t = setTimeout(onDone, 1500 + count * 90); return () => clearTimeout(t); }, [count, onDone]);
  if (!boxes?.length) return null;

  const w = Math.min(170, window.innerWidth * 0.3), h = w * 1.32, cx = window.innerWidth / 2 - w / 2, cy = window.innerHeight / 2 - h / 2;
  const spread = Math.min(w * 1.08, (window.innerWidth - w - 24) / Math.max(1, boxes.length - 1));
  return createPortal(
    <div aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 50, pointerEvents: "none" }}>
      {boxes.map((b, n) => {
        const x = cx + (n - (boxes.length - 1) / 2) * spread, wait = n * 0.07;
        return (
          <motion.div key={n} className="copy-fly" style={{ background: paper(n) }}
            initial={{ left: cx + n * 5, top: cy + n * 5, width: w, height: h, rotate: 0, opacity: 0 }}
            animate={{ left: [cx + n * 5, cx + n * 5, x, x, b.left], top: [cy + n * 5, cy + n * 5, cy, cy, b.top], width: [w, w, w, w, b.width], height: [h, h, h, h, b.height], rotate: [0, 0, (n - (boxes.length - 1) / 2) * 5, (n - (boxes.length - 1) / 2) * 5, 0], opacity: [0, 1, 1, 1, 1] }}
            transition={{ duration: 1.35, delay: wait, times: [0, 0.1, 0.42, 0.58, 1], ease: ["easeOut", [0.2, 0.9, 0.2, 1], "linear", [0.6, 0, 0.2, 1]] }} />
        );
      })}
    </div>, document.body);
}
