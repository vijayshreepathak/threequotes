"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { paperVar } from "./marks";

const rise = (delay = 0) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay, ease: [0.2, 0.8, 0.2, 1] as const } });

function Check() {
  return (
    <motion.div className="scene mini" {...rise()}>
      <div className="between small soft"><span>Claude drafted this</span><motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.35 }}>Saved</motion.span></div>
      <h3 style={{ fontSize: "1.125rem", margin: ".35rem 0 .7rem" }}>Furniture for the Pune office</h3>
      <div className="mline"><span><b>Office chair</b><br /><span className="small soft">Mesh back, lumbar support</span></span><motion.b className="qty" initial={{ backgroundColor: "rgba(255,224,122,0)" }} animate={{ backgroundColor: ["rgba(255,224,122,0)", "rgba(255,224,122,1)", "rgba(255,224,122,.55)"] }} transition={{ delay: 0.7, duration: 0.9 }}>
        <motion.s initial={{ opacity: 1 }} animate={{ opacity: 0.85 }} transition={{ delay: 0.7 }}>30</motion.s> <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.85 }}>32</motion.span></motion.b></div>
      <div className="mline"><span><b>Standing desk</b><br /><span className="small soft">1200 x 600 mm, dual motor</span></span><b className="qty">10</b></div>
      <motion.span className="btn sm" style={{ justifySelf: "end", marginTop: ".9rem" }} animate={{ scale: [1, 1, 0.94, 1] }} transition={{ delay: 1.5, duration: 0.4 }}>Publish to 3 vendors</motion.span>
    </motion.div>
  );
}
function Phone() {
  return (
    <motion.div className="scene phone" {...rise()}>
      <p className="small soft">Northbridge Labs would like your price</p>
      <h3 style={{ margin: ".2rem 0 .8rem" }}>Office chair, 32 nos</h3>
      <span className="small soft">Price for one, before GST</span>
      <div className="fake-input"><span className="soft">₹</span><motion.b initial={{ clipPath: "inset(0 100% 0 0)" }} animate={{ clipPath: "inset(0 0% 0 0)" }} transition={{ delay: 0.5, duration: 0.6 }}>7,200</motion.b></div>
      <p className="small" style={{ marginTop: ".6rem" }}>₹2,71,872 with GST</p>
      <div className="phone-foot"><motion.b initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }}>₹2,71,872</motion.b><motion.span className="btn sm" style={{ background: "var(--canary)", color: "var(--ink)" }} animate={{ scale: [1, 1, 0.94, 1] }} transition={{ delay: 1.4, duration: 0.4 }}>Seal and send</motion.span></div>
    </motion.div>
  );
}
function Award() {
  return (
    <motion.div className="scene mini" {...rise()}>
      <div className="between" style={{ flexWrap: "nowrap", alignItems: "start" }}><div><h3 style={{ fontSize: "1.125rem" }}>Award note RQ-012</h3><p className="small soft">Furniture for the Pune office</p></div>
        <motion.span className="stamp" style={{ fontSize: "1.05rem" }} initial={{ scale: 2.4, opacity: 0, rotate: 10 }} animate={{ scale: 1, opacity: 1, rotate: -5 }} transition={{ delay: 0.6, type: "spring", stiffness: 420, damping: 23 }}>Awarded</motion.span></div>
      <div className="mline" style={{ marginTop: ".8rem" }}><span className="tabbed" style={paperVar(1)}>Deccan, both items</span><b>₹5,50,000</b></div>
      <div className="mline"><span className="soft">Budget</span><span>₹6,00,000</span></div>
      <p className="small" style={{ marginTop: ".8rem" }}><b>Reason.</b> Lowest total, and the only one that arrives before the team does.</p>
    </motion.div>
  );
}

const STEPS: { title: string; text: string; scene: () => ReactNode }[] = [
  { title: "You check what Claude wrote", text: "Quantities, specs, dates and terms are all yours to change, and every edit saves itself. Paste a list from Excel if you already have one. No vendor sees anything until you publish.", scene: Check },
  { title: "Your vendor fills in one page", text: "It opens from WhatsApp, with no account and no app. They type a price and GST is worked out. They can skip an item, ask a question or say no.", scene: Phone },
  { title: "Finance gets the reason", text: "If the order didn't go to the cheapest, the app asks why and writes it down. Each winner gets a purchase order and confirms it with one tap.", scene: Award },
];

/** On a wide screen one stage stays put and acts out whichever step you're reading. On a phone each step carries its own. */
export function HowItWorks() {
  const [at, setAt] = useState(0);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) setAt(Number((e.target as HTMLElement).dataset.n)); }, { rootMargin: "-46% 0px -46% 0px" });
    list.current?.querySelectorAll("li").forEach((li) => seen.observe(li));
    return () => seen.disconnect();
  }, []);
  const Scene = STEPS[at].scene;
  return (
    <div className="how">
      <div className="how-stage" aria-hidden="true"><AnimatePresence mode="wait"><motion.div key={at} exit={{ opacity: 0, transition: { duration: 0.14 } }} style={{ width: "100%", display: "grid", justifyItems: "center" }}><Scene /></motion.div></AnimatePresence></div>
      <ol ref={list} className="how-steps">
        {STEPS.map((s, n) => (
          <li key={s.title} data-n={n} className={n === at ? "on" : ""}>
            <h3>{s.title}</h3><p>{s.text}</p>
            <div className="how-inline" aria-hidden="true"><InView>{() => <s.scene />}</InView></div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Holds a phone scene back until it's on screen, so its small animation isn't over before anyone sees it. */
function InView({ children }: { children: () => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShow(true); o.disconnect(); } }, { threshold: 0.35 });
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, []);
  return <div ref={box} style={{ width: "100%", minHeight: "15rem", display: "grid", placeItems: "center" }}>{show && children()}</div>;
}
