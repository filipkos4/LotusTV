"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { continueWatching, removeProgress, type ProgressEntry } from "@/lib/progress";

export function watchHref(type: string, metaId: string, videoId: string) {
  return `/watch/${encodeURIComponent(type)}/${encodeURIComponent(metaId)}?v=${encodeURIComponent(videoId)}`;
}

export function ContinueWatching() {
  const [items, setItems] = useState<ProgressEntry[]>([]);
  useEffect(() => setItems(continueWatching()), []);
  if (items.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl space-y-3">
      <h2 className="px-4 text-lg font-semibold md:px-8 md:text-xl">Nastavi gledati</h2>
      <div className="no-scrollbar flex gap-4 overflow-x-auto px-4 pb-2 md:px-8">
        {items.map((e) => (
          <div key={e.videoId} className="group relative w-64 shrink-0">
            <Link href={watchHref(e.type, e.metaId, e.videoId)} className="block">
              <div className="relative aspect-video overflow-hidden rounded-lg bg-surface-2 ring-1 ring-border group-hover:ring-accent">
                {e.poster && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.poster} alt="" className="h-full w-full object-cover opacity-70" />
                )}
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="rounded-full bg-black/60 p-3">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                  </span>
                </div>
                <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                  <div className="h-full bg-accent" style={{ width: `${Math.min(100, (e.time / e.duration) * 100)}%` }} />
                </div>
              </div>
              <p className="mt-2 truncate text-sm font-medium">{e.name}</p>
              <p className="text-xs text-muted">{e.label}</p>
            </Link>
            <button
              onClick={() => {
                removeProgress(e.videoId);
                setItems(continueWatching());
              }}
              className="absolute right-2 top-2 hidden rounded-full bg-black/70 px-2 text-xs group-hover:block"
              aria-label="Ukloni"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
