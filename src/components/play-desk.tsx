"use client";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { rupeesRounded } from "@/lib/format";
import { Envelope } from "./envelope";
import { paperVar } from "./marks";

interface Quote { vendor: string; paise: number; catch?: string }
interface Need { chip: string; ask: string; title: string; items: [string, string, string][]; quotes: Quote[]; win: number; lesson: string }

/** Three real buying traps. The amounts are worked out from unit prices with 18% GST, 5% for the pantry. */
const NEEDS: Need[] = [
  {
    chip: "Chairs and desks", ask: "40 office chairs and 12 standing desks for Bengaluru by the 22nd. Get me three quotes.", title: "Furniture for the Bengaluru office",
    items: [["Office chair", "Mesh back, lumbar support, 5-year warranty", "40"], ["Standing desk", "1200 x 600 mm, dual motor", "12"]],
    quotes: [{ vendor: "Kaveri", paise: 660328_00 }, { vendor: "Deccan", paise: 663632_00 }, { vendor: "Nandi", paise: 339840_00, catch: "No desks quoted" }],
    win: 0, lesson: "Nandi looked half the price. They had skipped the desks.",
  },
  {
    chip: "Laptops", ask: "11 laptops for people joining on the 4th. 16 GB, 3-year warranty. Three quotes please.", title: "Laptops for the January joiners",
    items: [["14-inch laptop", "16 GB, 512 GB SSD, 3-year on-site warranty", "11"], ["USB-C dock", "Two displays, 90 W charging", "11"]],
    quotes: [{ vendor: "Cubbon", paise: 868102_00, catch: "Arrives 9 days late" }, { vendor: "Silicon Lane", paise: 900812_00 }, { vendor: "Meridian", paise: 921580_00 }],
    win: 1, lesson: "Cubbon was cheapest, but eleven people would have started with no laptop.",
  },
  {
    chip: "Pantry", ask: "Coffee, tea and biscuits for 60 people, monthly. Ask our three usual shops.", title: "Pantry supplies, monthly",
    items: [["Filter coffee", "80:20 blend, 500 g packs", "24 packs"], ["Biscuits", "Digestive, 250 g packs", "90 packs"]],
    quotes: [{ vendor: "Malnad", paise: 14848_00, catch: "₹2,500 delivery" }, { vendor: "Jayanagar", paise: 13986_00 }, { vendor: "Brigade", paise: 14465_00, catch: "₹1,600 delivery" }],
    win: 1, lesson: "Malnad had the lowest prices. Their delivery charge made them the most expensive.",
  },
];

type Stage = "typing" | "written" | "sealed" | "open";

/**
 * The product, playable. The visitor picks a need and breaks the seals. Nothing here is a recording:
 * it's the envelope from the app, and the sheets sort themselves the way the app ranks them.
 */
export function PlayDesk() {
  const [pick, setPick] = useState(0);
  const [round, setRound] = useState(0);
  const [stage, setStage] = useState<Stage>("typing");
  const [typed, setTyped] = useState(0);
  const touched = useRef(false);
  const need = NEEDS[pick];

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ask = NEEDS[pick].ask;
    if (calm) { setTyped(ask.length); setStage("sealed"); return; }
    setStage("typing"); setTyped(0);
    const type = setInterval(() => setTyped((n) => Math.min(ask.length, n + 2)), 30);
    const done = ask.length / 2 * 30;
    const timers = [setTimeout(() => clearInterval(type), done + 60), setTimeout(() => setStage("written"), done + 250), setTimeout(() => setStage("sealed"), done + 1500)];
    // Someone who only watches still sees the ending, once.
    if (!touched.current) timers.push(setTimeout(() => { if (!touched.current) setStage("open"); }, done + 6500));
    return () => { clearInterval(type); timers.forEach(clearTimeout); };
  }, [pick, round]);

  const choose = (n: number) => { touched.current = true; setPick(n); setRound((r) => r + 1); };
  const open = useCallback(() => { touched.current = true; setStage("open"); }, []);
  const opened = stage === "open";

  return (
    <section className="play" aria-label="Try it: collect three quotes">
      <div className="play-ask">
        <div className="row" role="group" aria-label="What do you need?" style={{ gap: ".45rem" }}>
          {NEEDS.map((x, n) => <button key={x.chip} className="need" aria-pressed={n === pick} onClick={() => choose(n)}>{x.chip}</button>)}
        </div>
        <div className="play-chat"><span className="small">You, to Claude</span><p><span className="sr">{need.ask}</span><span aria-hidden="true">{need.ask.slice(0, typed)}{stage === "typing" && <i className="caret" />}</span></p></div>
      </div>

      <div className="play-sheet">
        <AnimatePresence mode="popLayout">
          {stage !== "typing" && (
            <motion.div key={`${pick}-${round}`} className="slipsheet" initial={{ y: -60, rotate: -5, opacity: 0 }} animate={{ y: 0, rotate: -1.6, opacity: 1 }} exit={{ y: 50, opacity: 0, transition: { duration: 0.16 } }} transition={{ type: "spring", stiffness: 190, damping: 19 }}>
              <h2>{need.title}</h2>
              <table><tbody>{need.items.map(([a, b, q], n) => <motion.tr key={a} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + n * 0.18 }}><td><b>{a}</b><br /><span className="small soft">{b}</span></td><td className="num">{q}</td></motion.tr>)}</tbody></table>
              <p className="small soft">Written by Claude, checked by you</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="play-envs">
        <div className="play-row">
          {(stage === "sealed" || opened) && need.quotes.map((q, n) => (
            <motion.div key={`${pick}-${round}-${q.vendor}`} layout transition={{ type: "spring", stiffness: 160, damping: 22 }} style={{ position: "relative" }}>
              <Envelope color={n} arrive open={opened} order={n} onRefuse={open} label={`Open the quote from ${q.vendor}`}><strong>{rupeesRounded(q.paise)}</strong></Envelope>
              <div className="play-name"><b>{q.vendor}</b><motion.span initial={false} animate={{ opacity: opened && q.catch ? 1 : 0, y: opened ? 0 : -4 }} transition={{ delay: opened ? 1.5 + n * 0.12 : 0 }}>{q.catch ?? "\u00a0"}</motion.span></div>
              {opened && n === need.win && <motion.span className="stamp play-stamp" style={paperVar(n)} initial={{ scale: 2.6, opacity: 0, rotate: 14 }} animate={{ scale: 1, opacity: 1, rotate: -8 }} transition={{ delay: 2.1, type: "spring", stiffness: 430, damping: 22 }}>Best buy</motion.span>}
            </motion.div>
          ))}
        </div>
        <div className="play-foot" aria-live="polite">
          {stage === "sealed" ? <motion.button className="btn big canary" onClick={open} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }}>Break the seals</motion.button>
            : opened ? <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.3 }}>{need.lesson} <button className="link" onClick={() => choose((pick + 1) % NEEDS.length)}>Try {NEEDS[(pick + 1) % NEEDS.length].chip.toLowerCase()}</button></motion.p>
            : <p className="faint">{stage === "typing" ? "Claude is reading" : "Sent to three vendors"}</p>}
        </div>
      </div>
    </section>
  );
}
