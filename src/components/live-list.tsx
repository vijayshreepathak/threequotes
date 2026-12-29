"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Asks "anything new?" every few seconds while the tab is visible, and refreshes the list when there is. */
export function LiveList({ mark }: { mark: string }) {
  const router = useRouter();
  const seen = useRef(mark);
  useEffect(() => { seen.current = mark; }, [mark]);
  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (document.hidden) return;
      const res = await fetch("/api/requests").catch(() => null);
      if (stopped || !res) return;
      if (res.status === 401) { router.refresh(); return; }
      if (!res.ok) return;
      const next = (await res.json()).mark;
      if (next !== seen.current) { seen.current = next; router.refresh(); }
    };
    const timer = setInterval(tick, 3000);
    document.addEventListener("visibilitychange", tick);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [router]);
  return null;
}
