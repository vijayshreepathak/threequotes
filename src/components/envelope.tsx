"use client";
import { motion, useAnimationControls, useMotionValue, useSpring, useTransform } from "motion/react";
import type { PointerEvent, ReactNode } from "react";
import { Lock, paperVar } from "./marks";

const OUT = [0.2, 0.8, 0.2, 1] as const;

interface Props {
  color: number; open?: boolean; arrive?: boolean; order?: number; children?: ReactNode;
  /** Shared with the comparison column, so the sheet that leaves the envelope is the one that lands there. */
  sheetId?: string;
  /** An arrival postmark, like the one a post office stamps on the back. */
  postmark?: { day: string; time: string };
  /** Pressing a sealed envelope shakes its head. */
  onRefuse?: () => void; label?: string;
}

/**
 * Sealed: flap down, lock on. Open: the lock pops, the flap folds up to show the security tint, and the
 * vendor's coloured sheet slides out. `order` staggers a row, so they open one after another.
 */
export function Envelope({ color, open = false, arrive = false, order = 0, children, sheetId, postmark, onRefuse, label }: Props) {
  const wait = order * 0.22;
  const shake = useAnimationControls();
  const px = useMotionValue(0), py = useMotionValue(0);
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-9, 9]), { stiffness: 220, damping: 18 });
  const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [8, -8]), { stiffness: 220, damping: 18 });
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5); py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const body = (
    <motion.div animate={shake} style={{ width: "100%" }}>
      <motion.div className="env" style={{ ...paperVar(color, "--paper"), rotateX, rotateY, transformPerspective: 800 } as object} onPointerMove={lean} onPointerLeave={() => { px.set(0); py.set(0); }}>
        <motion.div className="env-flap up" initial={false} animate={{ scaleY: open ? 1 : 0 }} transition={{ duration: 0.2, delay: open ? wait + 0.32 : 0, ease: "easeOut" }} />
        <div className="env-back" />
        <motion.div className="env-sheet" initial={false} animate={{ y: open ? "-48%" : "0%" }} transition={{ duration: 0.55, delay: open ? wait + 0.5 : 0, ease: OUT }}>
          {sheetId ? <motion.span layoutId={sheetId} className="env-paper" /> : <span className="env-paper" />}
          {open ? <span className="env-text">{children}</span> : null}
        </motion.div>
        <div className="env-front" />
        {postmark && <motion.span className="postmark" initial={arrive ? { scale: 1.9, opacity: 0 } : false} animate={{ scale: 1, opacity: open ? 0 : 0.62 }} transition={{ delay: arrive ? wait + 0.55 : 0, type: "spring", stiffness: 480, damping: 26 }}><b>{postmark.day}</b>{postmark.time}</motion.span>}
        <motion.div className="env-flap down" initial={false} animate={{ scaleY: open ? 0 : 1 }} transition={{ duration: 0.18, delay: open ? wait + 0.14 : 0.2, ease: "easeIn" }} />
        <motion.div className="env-seal" initial={false} animate={{ scale: open ? 0 : 1 }} transition={{ delay: open ? wait : 0.36, type: "spring", stiffness: 500, damping: 26 }}><Lock /></motion.div>
      </motion.div>
    </motion.div>
  );
  return (
    <motion.div initial={arrive ? { y: -90, x: 40, opacity: 0, rotate: 11 } : false} animate={{ y: 0, x: 0, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 170, damping: 17, delay: arrive ? wait : 0 }}>
      {onRefuse && !open
        ? <button type="button" className="env-press" aria-label={label} onClick={() => { void shake.start({ x: [0, -7, 7, -5, 5, 0], transition: { duration: 0.34 } }); onRefuse(); }}>{body}</button>
        : body}
    </motion.div>
  );
}
