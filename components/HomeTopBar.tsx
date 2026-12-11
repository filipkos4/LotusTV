"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Logo } from "./Logo";

/** Gornja traka početne na mobitelu: prozirna na vrhu, staklena nakon listanja */
export function HomeTopBar() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let on = false;
    const f = () => {
      const s = window.scrollY > 40;
      if (s !== on && ref.current) { on = s; ref.current.dataset.solid = s ? "1" : "0"; }
    };
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <div
      ref={ref}
      data-solid="0"
      className="group fixed inset-x-0 top-0 z-40 pt-[env(safe-area-inset-top)] transition-colors duration-300 data-[solid=1]:bg-bg/80 data-[solid=1]:backdrop-blur-xl md:hidden"
    >
      <div className="pointer-events-none absolute inset-0 -bottom-6 bg-gradient-to-b from-black/60 to-transparent transition-opacity group-data-[solid=1]:opacity-0" />
      <div className="relative flex h-12 items-center justify-between px-4">
        <Logo />
        <Link href="/settings/" aria-label="Postavke" className="glass flex h-9 w-9 items-center justify-center rounded-full active:scale-90">
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8.5" r="3.6" /><path d="M5 20c1-3.6 3.8-5.4 7-5.4s6 1.8 7 5.4" /></svg>
        </Link>
      </div>
    </div>
  );
}
