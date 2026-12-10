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
    <ol className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {episodes.map((e) => {
        const p = progress[e.videoId];
        const pct = p?.duration ? Math.min(100, (p.time / p.duration) * 100) : 0;
        const done = p ? isWatched(p) : false;
        const upcoming = e.airDate && new Date(e.airDate) > new Date();
        return (
          <li key={e.videoId}>
            <Link href={e.href} className="group block">
              <div className="relative aspect-video overflow-hidden rounded-xl bg-surface-2 ring-1 ring-white/5 transition group-hover:ring-accent/70">
                {e.still && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.still} alt="" loading="lazy" className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${upcoming ? "opacity-40 grayscale" : ""}`} />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                <span className="absolute bottom-2 left-2 text-3xl font-black text-white/90 drop-shadow">{e.number}</span>
                {e.runtime ? <span className="absolute bottom-2 right-2 rounded bg-black/60 px-1.5 text-xs">{e.runtime} min</span> : null}
                {upcoming && <span className="absolute right-2 top-2 rounded bg-gold px-1.5 text-xs font-bold text-black">{new Date(e.airDate!).toLocaleDateString("hr-HR")}</span>}
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/20 p-3 opacity-0 backdrop-blur transition group-hover:opacity-100">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                </span>
                {done && (
                  <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-black shadow">✓</span>
                )}
                {pct > 0 && !done && (
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20"><div className="h-full bg-accent" style={{ width: `${pct}%` }} /></div>
                )}
              </div>
              <p className="mt-2 line-clamp-1 text-sm font-semibold group-hover:text-accent-soft">{e.title}</p>
              {e.overview && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{e.overview}</p>}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
