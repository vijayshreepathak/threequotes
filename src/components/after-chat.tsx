"use client";
import { motion, useMotionTemplate, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { useRef, useState } from "react";

/** Hours since the chat, from Tuesday 4:10 pm to Friday 5:01 pm. Positions on the line are true to time. */
const START = 16 + 10 / 60, TOTAL = 72 + 50 / 60;
const EVENTS: { at: number; who: string; text: string; tone: string }[] = [
  { at: 0, who: "You", text: "Ask Claude for chairs and desks. It writes the request and you publish it.", tone: "var(--sheet)" },
  { at: 5.6, who: "Deccan", text: "Opens the link on his phone after closing the shop.", tone: "var(--pink)" },
  { at: 19.2, who: "Kaveri", text: "Asks if the chairs need a headrest. All three vendors get your answer.", tone: "var(--canary)" },
  { at: 30.8, who: "Nandi", text: "Sends a sealed quote at 10:58 pm. You're asleep.", tone: "var(--sky)" },
  { at: 47, who: "Deccan", text: "Drops his price before the deadline. Nobody sees the old one or the new one.", tone: "var(--pink)" },
  { at: TOTAL, who: "Threequotes", text: "Closes bidding at 5:00 pm sharp. Nobody had to remember.", tone: "var(--gold)" },
];
const DAYS = ["Tuesday", "Wednesday", "Thursday", "Friday"];

function clockAt(hours: number) {
  const mins = Math.round((START + hours) * 60), t = mins / 60, h = Math.floor(t) % 24, m = mins % 60;
  return { day: DAYS[Math.min(3, Math.floor(t / 24))], time: `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}` };
}

// Sky colours at each hour of the story: three evenings, three nights, three mornings.
const HOURS = [0, 2.5, 5, 14, 16, 26, 29, 38, 40, 50, 53, 62, 64, TOTAL];
const SKY = ["#cfe0f7", "#f6c99a", "#141c47", "#141c47", "#cfe0f7", "#f6c99a", "#141c47", "#141c47", "#cfe0f7", "#f6c99a", "#141c47", "#141c47", "#cfe0f7", "#dbe8fa"];
// Text flips quickly, halfway through each dusk and dawn, so it never sits at the same tone as the sky.
const FLIPS = [3.2, 3.5, 14.9, 15.1, 27, 27.3, 38.9, 39.1, 51, 51.3, 62.9, 63.1], DARK = "#17204d", LIGHT = "#ffffff";
const INK = [DARK, LIGHT, LIGHT, DARK, DARK, LIGHT, LIGHT, DARK, DARK, LIGHT, LIGHT, DARK];

/** Scroll is the clock. Three days pass while you read, and the chat that started it all is long closed. */
export function AfterChat() {
  const box = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: box, offset: ["start start", "end end"] });
  const hours = useTransform(scrollYProgress, [0.03, 0.95], [0, TOTAL], { clamp: true });
  const [now, setNow] = useState(0);
  useMotionValueEvent(hours, "change", (h) => setNow(Math.round(h * 12) / 12));
  const background = useTransform(hours, HOURS, SKY), color = useTransform(hours, FLIPS, INK);
  const progress = useTransform(hours, (h) => h / TOTAL);
  // The sun is up from six to six. The moon takes the other half.
  const turn = useTransform(hours, (h) => (((START + h - 6) % 12) / 12));
  const left = useMotionTemplate`${useTransform(turn, (t) => 56 + t * 38)}%`;
  const top = useMotionTemplate`${useTransform(turn, (t) => 46 - Math.sin(t * Math.PI) * 34)}%`;
  const c = clockAt(now), last = EVENTS.filter((e) => now >= e.at - 0.1).length - 1;
  const night = (START + now) % 24 >= 18 || (START + now) % 24 < 6;

  return (
    <section ref={box} className="after" aria-label="What happens after the chat ends">
      <motion.div className="after-stage" style={{ background, color }}>
        <motion.i aria-hidden="true" className={`orb ${night ? "moon" : ""}`} style={{ left, top }} />
        <div className="wrap after-in">
          <h2>The chat takes two minutes. The buying takes three days.</h2>
          <p className="after-clock" aria-hidden="true"><b>{c.time}</b><span>{c.day}</span></p>
          <div className="after-line" aria-hidden="true">
            <motion.span style={{ scaleX: progress }} />
            {EVENTS.map((e, n) => <i key={n} className={n <= last ? "on" : ""} style={{ left: `${(e.at / TOTAL) * 100}%`, background: n <= last ? e.tone : undefined }} />)}
          </div>
          <ol className="after-events">
            {EVENTS.map((e, n) => (
              <li key={n} className={n < last ? "past" : n === last ? "now" : ""} style={{ background: e.tone, "--n": n - last } as object}><b>{e.who}</b><span className="after-when">{clockAt(e.at).day}, {clockAt(e.at).time}</span><p>{e.text}</p></li>
            ))}
          </ol>
        </div>
      </motion.div>
    </section>
  );
}
