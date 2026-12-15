"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSettings } from "@/lib/settings";
import { HeroTrailer } from "./HeroTrailer";
import { ResumeButton } from "./ResumeButton";
import { watchHref } from "@/lib/mappers";
import { tap } from "@/lib/haptics";

export interface HeroSlide {
  href: string;
  title: string;
  /** izvorni (kineski) naziv */
  original?: string;
  backdrop?: string;
  logo?: string;
  overview?: string;
  year?: string;
  rating?: number;
  genres?: string[];
  poster?: string;
  status?: string;
  trailer?: string;
  metaId?: string;
}

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [i, setI] = useState(0);
  const [{ heroAutoplay, heroTrailer }] = useSettings();
  const [trailerOn, setTrailerOn] = useState(false);
  // jedan trailer po posjeti naslovnoj (video u petlji brzo troši bateriju)
  const [trailerDone, setTrailerDone] = useState(false);
  const [muted, setMuted] = useState(true);
  const [desk, setDesk] = useState<boolean | null>(null);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 768px)");
    const f = () => setDesk(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  // dok je naslovna izvan ekrana: bez trailera i bez listanja (glatko skrolanje)
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const f = () => setInView(window.scrollY < window.innerHeight * 0.6);
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  const cur = slides[i];
  // trailer krene 2,5 s nakon što se slajd pojavi; dok traje, nema automatskog listanja
  useEffect(() => {
    setTrailerOn(false);
    if (!heroTrailer || !cur?.trailer || !inView || trailerDone) return;
    const t = setTimeout(() => setTrailerOn(true), 2500);
    return () => clearTimeout(t);
  }, [i, heroTrailer, cur?.trailer, inView, trailerDone]);
  useEffect(() => {
    if (slides.length < 2 || !heroAutoplay || trailerOn || !inView) return;
    const t = setInterval(() => setI((x) => (x + 1) % slides.length), 8000);
    return () => clearInterval(t);
  }, [slides.length, heroAutoplay, trailerOn, inView]);
  const touch = useRef<number | null>(null);
  if (!slides.length) return null;
  const s = slides[i];
  const go = (d: number) => { tap(); setI((x) => (x + d + slides.length) % slides.length); };
  const trailer = trailerOn && s.trailer ? (
    <HeroTrailer key={s.trailer} ytKey={s.trailer} muted={muted} onEnd={() => { setTrailerOn(false); setTrailerDone(true); if (slides.length > 1) setI((x) => (x + 1) % slides.length); }} />
  ) : null;
  const muteBtn = trailerOn && s.trailer ? (
    <button onClick={() => { tap(); setMuted((m) => !m); }} aria-label={muted ? "Uključi zvuk" : "Isključi zvuk"} className="glass absolute right-4 top-[calc(env(safe-area-inset-top)+3.75rem)] z-10 flex h-10 w-10 items-center justify-center rounded-full md:right-10 md:top-24">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M5 10v4h3l5 4V6L8 10H5z" fill="currentColor" />
        {muted ? <path d="m17 9 5 6m0-6-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
      </svg>
    </button>
  ) : null;

  return (
    <>
    {/* Mobitel: plakat preko cijelog zaslona, logo i podaci u sredini */}
    <section
      className="relative h-[88svh] min-h-[560px] w-full overflow-hidden md:hidden"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        touch.current = null;
      }}
    >
      {slides.map((sl, n) => (
        <div key={sl.href} className={`absolute inset-0 transition-opacity duration-700 ${n === i ? "opacity-100" : "opacity-0"}`}>
          {(sl.poster ?? sl.backdrop) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={sl.poster ?? sl.backdrop} alt="" className="h-full w-full object-cover object-top" />
          )}
        </div>
      ))}
      {desk === false && trailer}
      {desk === false && muteBtn}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg via-bg/40 via-35% to-transparent" />
      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/50 to-transparent" />

      <div key={s.href} className="absolute inset-x-0 bottom-0 flex animate-fadeup flex-col items-center px-6 pb-8 text-center">
        {s.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.logo} alt={s.title} className="mb-5 max-h-24 max-w-[78%] object-contain drop-shadow-[0_4px_20px_rgba(0,0,0,.8)]" />
        ) : (
          <h1 className="mb-4 text-4xl font-black leading-[1.05] tracking-tight drop-shadow-xl">{s.title}</h1>
        )}
        <p className="text-[15px] font-semibold text-fg/95">
          {["Serija", s.genres?.[0], s.year && `${s.year}${s.status === "U tijeku" ? "–" : ""}`].filter(Boolean).join("  •  ")}
        </p>
        <div className="mt-2.5 flex items-center gap-2.5">
          {s.status && (
            <span className="rounded-lg border border-white/60 px-2.5 py-0.5 text-xs font-bold uppercase tracking-[0.12em]">{s.status}</span>
          )}
          {s.status && s.rating ? <span className="text-fg/50">•</span> : null}
          {s.rating ? (
            <span className="flex items-center gap-1.5 text-sm font-bold text-gold">
              <span className="rounded bg-gold px-1 text-[11px] font-black text-black">TMDB</span>
              {s.rating.toFixed(1)}
            </span>
          ) : null}
        </div>
        <div className="mt-5 flex items-center gap-3">
          {s.metaId && <ResumeButton metaId={s.metaId} fallbackHref={watchHref("series", s.metaId, `${s.metaId}:1:1`)} label="Pusti" />}
          <Link href={s.href} onClick={() => tap()} className="glass glass-shine rounded-full px-7 py-3 text-[17px] font-bold active:scale-95 transition">
            Detalji
          </Link>
        </div>
        {slides.length > 1 && (
          <div className="mt-5 flex items-center gap-2">
            {slides.map((sl, n) => (
              <button
                key={sl.href}
                onClick={() => setI(n)}
                aria-label={`Slajd ${n + 1}`}
                className={`h-2 rounded-full transition-all ${n === i ? "w-9 bg-fg" : "w-2 bg-fg/80"}`}
              />
            ))}
          </div>
        )}
      </div>
    </section>

    {/* Računalo */}
    <section className="relative hidden h-[88vh] min-h-[520px] w-full overflow-hidden md:block">
      {slides.map((sl, n) => (
        <div key={sl.href} className={`absolute inset-0 transition-opacity duration-1000 ${n === i ? "opacity-100" : "opacity-0"}`}>
          {sl.backdrop && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={sl.backdrop} alt="" className={`h-full w-full object-cover ${n === i ? "animate-kenburns" : ""}`} />
          )}
        </div>
      ))}
      {desk === true && trailer}
      {desk === true && muteBtn}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-bg via-bg/60 to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg via-transparent to-bg/40" />

      <div className="relative mx-auto flex h-full max-w-[1600px] flex-col justify-end px-4 pb-20 md:px-10 md:pb-28">
        <div key={s.href} className="max-w-2xl animate-fadeup">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-gold">Popularno u Kini</p>
          {s.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.logo} alt={s.title} className="mb-4 max-h-28 max-w-[80%] object-contain object-left drop-shadow-2xl md:max-h-36" />
          ) : (
            <h1 className="text-4xl font-black leading-[1.05] tracking-tight drop-shadow-xl md:text-7xl">{s.title}</h1>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            {s.rating ? <span className="rounded bg-gold px-1.5 py-0.5 text-xs font-black text-black">★ {s.rating.toFixed(1)}</span> : null}
            {s.year && <span className="text-fg/80">{s.year}</span>}
            {s.genres?.map((g) => (
              <span key={g} className="rounded-full border border-white/20 bg-white/5 px-2.5 py-0.5 text-xs">{g}</span>
            ))}
          </div>
          {s.overview && <p className="mt-4 line-clamp-3 text-sm text-fg/85 md:text-lg">{s.overview}</p>}
          <div className="mt-6 flex gap-3">
            <Link href={s.href} className="flex items-center gap-2 rounded-full bg-fg px-7 py-3 font-bold text-bg shadow-xl transition hover:scale-105">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              Gledaj
            </Link>
            <Link href={s.href} className="rounded-full border border-white/20 bg-white/10 px-7 py-3 font-semibold backdrop-blur transition hover:bg-white/20">
              Detalji
            </Link>
          </div>
        </div>
        {slides.length > 1 && (
          <div className="absolute bottom-8 right-4 flex gap-1.5 md:right-10">
            {slides.map((sl, n) => (
              <button
                key={sl.href}
                onClick={() => setI(n)}
                aria-label={`Slajd ${n + 1}`}
                className={`h-1.5 rounded-full transition-all ${n === i ? "w-8 bg-fg" : "w-3 bg-white/30 hover:bg-white/60"}`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
    </>
  );
}
