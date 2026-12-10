"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { continueWatching, removeProgress, type ProgressEntry } from "@/lib/progress";
import { Rail } from "./Rail";

export function watchHref(type: string, metaId: string, videoId: string) {
  return `/watch/${encodeURIComponent(type)}/${encodeURIComponent(metaId)}?v=${encodeURIComponent(videoId)}`;
}

export function ContinueWatching() {
  const [items, setItems] = useState<ProgressEntry[]>([]);
  useEffect(() => setItems(continueWatching()), []);
  if (items.length === 0) return null;

  return (
    <Rail title="Nastavi gledati">
      {items.map((e) => (
        <div key={e.videoId} className="group relative w-[70vw] max-w-[320px] shrink-0 snap-start sm:w-72">
          <Link href={watchHref(e.type, e.metaId, e.videoId)} className="block">
            <div className="relative aspect-video overflow-hidden rounded-xl bg-surface-2 ring-1 ring-white/5 transition group-hover:ring-accent/70">
              {e.poster && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={e.poster} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/15 p-3 opacity-0 backdrop-blur transition group-hover:opacity-100">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              </span>
              <div className="absolute inset-x-3 bottom-3">
                <p className="line-clamp-1 text-sm font-bold">{e.name}</p>
                <p className="text-xs text-fg/70">{e.label} · još {Math.max(1, Math.round((e.duration - e.time) / 60))} min</p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (e.time / e.duration) * 100)}%` }} />
                </div>
              </div>
            </div>
          </Link>
          <button
            onClick={() => { removeProgress(e.videoId); setItems(continueWatching()); }}
            className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs opacity-0 backdrop-blur transition group-hover:opacity-100"
            aria-label="Ukloni"
          >✕</button>
        </div>
      ))}
    </Rail>
  );
}
