"use client";

import Link from "next/link";
import { FadeImg } from "./FadeImg";
import { getTv } from "@/lib/tmdb";
import { tap } from "@/lib/haptics";

export interface PosterItem {
  href: string;
  title: string;
  poster?: string;
  year?: string;
  rating?: number;
  sub?: string;
}

function PosterCard({ item }: { item: PosterItem }) {
  // dodir unaprijed učita podatke serije
  const warm = () => { const id = item.href.match(/^\/drama\/\?id=(\d+)/)?.[1]; if (id) getTv(id).catch(() => {}); };
  return (
    <Link href={item.href} onClick={() => tap()} onPointerDown={warm} className="group block w-full transition active:scale-[.97]">
      <div className="shimmer relative aspect-[2/3] overflow-hidden rounded-2xl shadow-lg shadow-black/40 ring-1 ring-white/5 transition duration-300 group-hover:-translate-y-1 group-hover:ring-accent/70">
        {item.poster ? (
          <FadeImg src={item.poster} alt={item.title} loading="lazy" className="h-full w-full object-cover duration-500 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-end bg-gradient-to-br from-accent/30 via-surface-2 to-surface p-3 text-sm font-bold">{item.title}</div>
        )}
        {item.rating ? (
          <span className="glass-lite absolute left-1.5 top-1.5 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold text-gold">
            ★<span className="text-white">{item.rating.toFixed(1)}</span>
          </span>
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent opacity-0 transition group-hover:opacity-100" />
      </div>
      <p className="mt-2 line-clamp-1 text-[15px] font-bold">{item.title}</p>
      <p className="line-clamp-1 text-[13px] font-semibold text-muted">{[item.year, item.sub].filter(Boolean).join(" · ")}</p>
    </Link>
  );
}

export function PosterGrid({ items }: { items: PosterItem[] }) {
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 md:gap-5 lg:grid-cols-6 xl:grid-cols-7">
      {items.map((it) => (
        <PosterCard key={it.href} item={it} />
      ))}
    </div>
  );
}
