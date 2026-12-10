"use client";

import { useEffect, useRef, useState } from "react";
import { tap } from "@/lib/haptics";

/** Povuci prema dolje na vrhu stranice za osvježavanje (kao u iOS aplikacijama) */
export function PullToRefresh({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: React.ReactNode }) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<number | null>(null);
  const armed = useRef(false);
  const LIMIT = 80;

  useEffect(() => {
    const down = (e: TouchEvent) => { start.current = window.scrollY <= 0 && !busy ? e.touches[0].clientY : null; armed.current = false; };
    const move = (e: TouchEvent) => {
      if (start.current === null) return;
      const d = e.touches[0].clientY - start.current;
      if (d <= 0) return setPull(0);
      const v = Math.min(120, d * 0.5);
      if (v >= LIMIT && !armed.current) { armed.current = true; tap("medium"); }
      if (v < LIMIT) armed.current = false;
      setPull(v);
    };
    const up = () => {
      if (start.current === null) return;
      start.current = null;
      if (armed.current) {
        setBusy(true);
        setPull(56);
        onRefresh().finally(() => { setBusy(false); setPull(0); });
      } else setPull(0);
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
    };
  }, [busy, onRefresh]);

  return (
    <>
      <div
        className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-40 flex justify-center transition-opacity"
        style={{ opacity: pull > 8 ? 1 : 0, transform: `translateY(${pull * 0.6}px)` }}
      >
        <span className="glass flex h-10 w-10 items-center justify-center rounded-full">
          <svg viewBox="0 0 24 24" className={`h-5 w-5 ${busy ? "animate-spin" : ""}`} style={{ transform: busy ? undefined : `rotate(${pull * 3}deg)` }} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" />
          </svg>
        </span>
      </div>
      <div style={{ transform: pull ? `translateY(${pull * 0.4}px)` : undefined, transition: start.current === null ? "transform .3s" : undefined }}>{children}</div>
    </>
  );
}
