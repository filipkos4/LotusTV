"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isWatched, readProgress, type ProgressEntry } from "@/lib/progress";

export interface EpisodeCardData {
  videoId: string;
  href: string;
  number: number;
  title: string;
  still?: string;
  overview?: string;
  runtime?: number;
  airDate?: string;
}

export function EpisodeGrid({ episodes }: { episodes: EpisodeCardData[] }) {
  const [progress, setProgress] = useState<Record<string, ProgressEntry>>({});
  useEffect(() => setProgress(readProgress()), []);

  return (
    <ol className="grid gap-x-4 gap-y-4 sm:grid-cols-2 sm:gap-y-6 2xl:grid-cols-3">
      {episodes.map((e) => {
        const p = progress[e.videoId];
        const pct = p?.duration ? Math.min(100, (p.time / p.duration) * 100) : 0;
        const done = p ? isWatched(p) : false;
        const upcoming = e.airDate && new Date(e.airDate) > new Date();
        const date = e.airDate ? new Date(e.airDate).toLocaleDateString("hr-HR", { day: "numeric", month: "short" }) : null;
        return (
          <li key={e.videoId}>
            <Link href={e.href} className="group flex gap-3.5 rounded-2xl transition active:scale-[.98] sm:block">
              <div className="relative aspect-video w-[42%] shrink-0 self-start overflow-hidden rounded-xl bg-surface-2 ring-1 ring-white/5 transition group-hover:ring-accent/70 sm:w-full">
                {e.still && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.still} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${upcoming ? "opacity-40 grayscale" : ""}`} />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                <span className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 ring-1 ring-white/30 sm:h-11 sm:w-11 sm:opacity-0 sm:transition sm:group-hover:opacity-100">
                  <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4 sm:h-5 sm:w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                </span>
                {done && (
                  <span className="check-in absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent shadow">
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="white" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                  </span>
                )}
                {pct > 0 && !done && (
                  <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25"><div className="h-full bg-accent" style={{ width: `${pct}%` }} /></div>
                )}
              </div>
              <div className="min-w-0 flex-1 py-0.5 sm:mt-2.5 sm:py-0">
                <p className="line-clamp-2 text-[15px] font-semibold leading-snug group-hover:text-accent-soft">
                  <span className="text-fg/50">{e.number}. </span>{e.title}
                </p>
                <p className="mt-0.5 text-[12.5px] font-medium text-fg/45">
                  {upcoming ? <span className="font-bold text-gold">Izlazi {date}</span> : [e.runtime ? `${e.runtime} min` : null, date].filter(Boolean).join(" · ")}
                </p>
                {e.overview && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-fg/60">{e.overview}</p>}
              </div>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
