"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSettings } from "@/lib/settings";

export interface HeroSlide {
  href: string;
  title: string;
  backdrop?: string;
  logo?: string;
  overview?: string;
  year?: string;
  rating?: number;
  genres?: string[];
  poster?: string;
  status?: string;
}

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [i, setI] = useState(0);
  const [{ heroAutoplay }] = useSettings();
  useEffect(() => {
    if (slides.length < 2 || !heroAutoplay) return;
    const t = setInterval(() => setI((x) => (x + 1) % slides.length), 8000);
    return () => clearInterval(t);
  }, [slides.length, heroAutoplay]);
  const touch = useRef<number | null>(null);
  if (!slides.length) return null;
  const s = slides[i];
  const go = (d: number) => setI((x) => (x + d + slides.length) % slides.length);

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
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/40 via-35% to-transparent" />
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
        <Link href={s.href} className="mt-5 rounded-full bg-fg px-9 py-3 text-[17px] font-bold text-bg shadow-xl active:scale-95 transition">
          Detalji
        </Link>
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
      <div className="absolute inset-0 bg-gradient-to-r from-bg via-bg/60 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-transparent to-bg/40" />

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
              <span key={g} className="rounded-full border border-white/20 bg-white/5 px-2.5 py-0.5 text-xs backdrop-blur">{g}</span>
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
