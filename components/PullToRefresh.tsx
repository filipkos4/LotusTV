"use client";

import { useEffect, useRef, useState } from "react";
import { tap } from "@/lib/haptics";

/**
 * Povuci prema dolje na vrhu stranice za osvježavanje (kao u iOS aplikacijama).
 * Pomak se piše izravno u DOM (bez React stanja), pa skrolanje ostaje glatko.
 */
export function PullToRefresh({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const ind = useRef<HTMLDivElement>(null);
  const icon = useRef<SVGSVGElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;
  const LIMIT = 80;

  useEffect(() => {
    let start: number | null = null;
    let armed = false;
    let pull = 0;
    const paint = (v: number, animate: boolean) => {
      pull = v;
      if (ind.current) {
        ind.current.style.opacity = v > 8 ? "1" : "0";
        ind.current.style.transform = `translateY(${v * 0.6}px)`;
      }
      if (icon.current && !busyRef.current) icon.current.style.transform = `rotate(${v * 3}deg)`;
      if (body.current) {
        body.current.style.transition = animate ? "transform .3s" : "none";
        body.current.style.transform = v ? `translateY(${v * 0.4}px)` : "";
      }
    };
    const down = (e: TouchEvent) => {
      start = window.scrollY <= 0 && !busyRef.current ? e.touches[0].clientY : null;
      armed = false;
    };
    const move = (e: TouchEvent) => {
      if (start === null) return;
      const d = e.touches[0].clientY - start;
      if (d <= 0 || window.scrollY > 0) {
        if (pull) paint(0, false);
        if (window.scrollY > 0) start = null;
        return;
      }
      const v = Math.min(120, d * 0.5);
      if (v >= LIMIT && !armed) { armed = true; tap("medium"); }
      if (v < LIMIT) armed = false;
      paint(v, false);
    };
    const up = () => {
      if (start === null) return;
      start = null;
      if (armed) {
        busyRef.current = true;
        setBusy(true);
        paint(56, true);
        refresh.current().finally(() => { busyRef.current = false; setBusy(false); paint(0, true); });
      } else if (pull) paint(0, true);
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up, { passive: true });
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
    };
  }, []);

  return (
    <>
      <div
        ref={ind}
        className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-40 flex justify-center transition-opacity"
        style={{ opacity: 0 }}
      >
        <span className="glass flex h-10 w-10 items-center justify-center rounded-full">
          <svg ref={icon} viewBox="0 0 24 24" className={`h-5 w-5 ${busy ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" />
          </svg>
        </span>
      </div>
      <div ref={body}>{children}</div>
    </>
  );
}
