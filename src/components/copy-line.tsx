"use client";
import { useState } from "react";
export function CopyLine({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copyline">
      <code tabIndex={0}>{text}</code>
      <button className="btn quiet" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch { window.prompt("Copy this:", text); } }}>{done ? "Copied" : label}</button>
    </div>
  );
}
