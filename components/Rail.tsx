"use client";

import Link from "next/link";
import { useRef } from "react";

/** Vodoravni red s naslovom i strelicama (na mobitelu se listanje radi prstom) */
export function Rail({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });

  return (
    <section className="group/rail relative mx-auto max-w-[1600px] [content-visibility:auto] [contain-intrinsic-size:auto_340px]">
      <div className="mb-3 flex items-end justify-between px-4 md:px-10">
        <h2 className="text-[22px] font-extrabold tracking-tight md:text-2xl">{title}</h2>
        {href && (
          <Link href={href} aria-label="Prikaži sve" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1c1c20] text-lg ring-1 ring-white/5">›</Link>
        )}
      </div>
      <div className="relative">
        <button
          onClick={() => scroll(-1)}
          aria-label="Lijevo"
          className="absolute inset-y-0 left-0 z-10 hidden w-10 items-center justify-center bg-gradient-to-r from-bg to-transparent text-3xl opacity-0 transition group-hover/rail:opacity-100 md:flex"
        >‹</button>
        <div ref={ref} className="no-scrollbar flex snap-x overscroll-x-contain scroll-px-4 gap-3 overflow-x-auto scroll-smooth px-4 pb-2 md:scroll-px-10 md:gap-4 md:px-10">
          {children}
        </div>
        <button
          onClick={() => scroll(1)}
          aria-label="Desno"
          className="absolute inset-y-0 right-0 z-10 hidden w-10 items-center justify-center bg-gradient-to-l from-bg to-transparent text-3xl opacity-0 transition group-hover/rail:opacity-100 md:flex"
        >›</button>
      </div>
    </section>
  );
}
