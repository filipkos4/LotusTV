"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FadeImg } from "./FadeImg";
import { useHeroLink } from "@/lib/transition";
import { tap } from "@/lib/haptics";

export interface PosterItem {
  href: string;
  title: string;
  poster?: string;
  year?: string;
  rating?: number;
  sub?: string;
}

export function PosterCard({ item, wide = false }: { item: PosterItem; wide?: boolean }) {
  const router = useRouter();
  const hero = useHeroLink(item.href, router.push);
  return (
    <Link href={item.href} onClick={(e) => { tap(); hero.onClick(e); }} onPointerDown={hero.onPointerDown} className={`group block shrink-0 snap-start transition active:scale-[.97] ${wide ? "w-full" : "w-[34vw] max-w-[200px] sm:w-40 md:w-48"}`}>
      <div ref={hero.ref} className="shimmer relative aspect-[2/3] overflow-hidden rounded-2xl shadow-lg shadow-black/40 ring-1 ring-white/5 transition duration-300 group-hover:-translate-y-1 group-hover:ring-accent/70">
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

/** Kartica za "Top 10": veliki obrubljeni broj lijevo od postera */
export function TopTenCard({ item, rank }: { item: PosterItem; rank: number }) {
  const router = useRouter();
  const hero = useHeroLink(item.href, router.push);
  return (
    <Link href={item.href} onClick={(e) => { tap(); hero.onClick(e); }} onPointerDown={hero.onPointerDown} className="group flex shrink-0 snap-start items-end active:scale-[.97] transition">
      <span
        aria-hidden
        className="-mr-4 select-none text-[118px] font-black leading-[.78] tracking-[-.08em] text-bg md:text-[150px]"
        style={{ WebkitTextStroke: "2.5px rgba(255,255,255,.55)" }}
      >
        {rank}
      </span>
      <div ref={hero.ref} className="shimmer relative aspect-[2/3] w-[28vw] max-w-[150px] overflow-hidden rounded-xl shadow-lg shadow-black/50 ring-1 ring-white/10 md:w-36">
        {item.poster && <FadeImg src={item.poster} alt={item.title} loading="lazy" className="h-full w-full object-cover" />}
      </div>
    </Link>
  );
}

export interface PersonItem {
  href: string;
  name: string;
  photo?: string;
  role?: string;
}

export function PersonCard({ p, grid }: { p: PersonItem; grid?: boolean }) {
  return (
    <Link href={p.href} className={`group block shrink-0 snap-start text-center ${grid ? "w-full" : "w-24 md:w-32"}`}>
      <div className={`mx-auto aspect-square overflow-hidden rounded-full bg-surface-2 ring-2 ring-white/5 transition group-hover:ring-accent ${grid ? "w-[86%] max-w-32" : "w-24 md:w-32"}`}>
        {p.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.photo} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
        ) : (
          <div className="flex h-full items-center justify-center text-2xl font-bold text-muted">{p.name.slice(0, 1)}</div>
        )}
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-semibold leading-tight group-hover:text-accent-soft">{p.name}</p>
      {p.role && <p className="line-clamp-2 text-xs text-muted">{p.role}</p>}
    </Link>
  );
}

export function PosterGrid({ items }: { items: PosterItem[] }) {
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 md:gap-5 lg:grid-cols-6 xl:grid-cols-7">
      {items.map((it) => (
        <PosterCard key={it.href} item={it} wide />
      ))}
    </div>
  );
}
