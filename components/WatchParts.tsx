"use client";

// Dijelovi web stranice izvora (preglednik na računalu i ugrađeni player); iOS koristi nativni ekran
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { browserWarning, playKind } from "@/lib/streams";
import { tap } from "@/lib/haptics";
import { isWatched, readProgress } from "@/lib/progress";
import { watchHref } from "@/lib/mappers";
import { streamInfo, type StreamInfo } from "@/lib/streamInfo";
import { FadeImg } from "@/components/FadeImg";
import { usesInfuse } from "@/lib/launch";
import type { Entry, WatchProps as Props } from "@/components/WatchClient";

export function clock(t: number) {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = Math.floor(t % 60);
  const mm = String(m).padStart(h ? 2 : 1, "0"), ss = String(sec).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function summary(i: StreamInfo) {
  return [i.quality === "?" ? null : i.quality, i.source, i.size].filter(Boolean).join(" · ") || "izvor";
}

/** Pozadina serije preko cijelog zaslona (iza logotipa i izvora) */
export function Backdrop({ p }: { p: Props }) {
  const img = p.background ?? p.poster ?? p.seriesPoster;
  return (
    <div className="absolute inset-x-0 top-0 h-[46svh] overflow-hidden md:fixed md:inset-0 md:h-auto">
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="animate-kenburns absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-accent/30 to-bg" />
      )}
      <div className="absolute inset-0 bg-black/20 md:bg-black/35" />
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 via-30% to-transparent to-70% md:hidden" />
      <div className="absolute inset-0 hidden bg-gradient-to-r from-black/70 via-black/20 to-black/60 md:block" />
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/50 to-transparent" />
    </div>
  );
}

/** Ostale epizode iste sezone, trenutna označena */
export function EpisodeRail({ p, compact }: { p: Props; compact?: boolean }) {
  const fallback = p.poster ?? p.seriesPoster;
  const [prog, setProg] = useState<Record<string, { pct: number; done: boolean }>>({});
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const all = readProgress();
    const out: Record<string, { pct: number; done: boolean }> = {};
    for (const x of p.episodes ?? []) {
      const e = all[x.videoId];
      if (e?.duration) out[x.videoId] = { pct: Math.min(100, (e.time / e.duration) * 100), done: isWatched(e) };
    }
    setProg(out);
    const cur = ref.current?.querySelector<HTMLElement>("[data-current]");
    if (cur && ref.current) ref.current.scrollLeft = cur.offsetLeft - 16;
  }, [p.episodes]);

  return (
    <section>
      <h2 className={compact ? "mb-2.5 text-[15px] font-extrabold text-fg/80" : "mb-3 text-[22px] font-black tracking-tight"}>Epizode</h2>
      <div ref={ref} className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 md:-mx-10 md:scroll-px-10 md:px-10">
        {p.episodes!.map((x) => {
          const cur = x.videoId === p.videoId;
          const pr = prog[x.videoId];
          return (
            <Link
              key={x.videoId}
              href={watchHref(p.type, p.metaId, x.videoId)}
              data-current={cur ? "" : undefined}
              onClick={() => tap()}
              className={`shrink-0 snap-start transition active:scale-[0.97] ${compact ? "w-40" : "w-[46vw] max-w-[240px] sm:w-56"}`}
            >
              <div className={`shimmer relative aspect-video overflow-hidden rounded-2xl ${cur ? "ring-[2.5px] ring-accent" : "ring-1 ring-white/10"}`}>
                {x.still ? (
                  <FadeImg src={x.still} alt="" loading="lazy" className={`h-full w-full object-cover ${pr?.done && !cur ? "opacity-60" : ""}`} />
                ) : (
                  // TMDB često nema slike epizoda: zamućena slika serije i veliki broj epizode
                  <>
                    {fallback && <FadeImg src={fallback} alt="" loading="lazy" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-[6px]" />}
                    <span className="absolute inset-0 bg-gradient-to-br from-white/[.06] to-black/40" />
                    <span className={`absolute inset-0 flex items-center justify-center text-[44px] font-black tabular-nums tracking-tight ${pr?.done && !cur ? "text-fg/35" : "text-fg/90"}`}>
                      {x.label.split("E").pop()}
                    </span>
                  </>
                )}
                {cur && <span className="absolute left-2 top-2 rounded-lg bg-accent px-2 py-0.5 text-[11px] font-extrabold">Sada</span>}
                {pr?.done && !cur && (
                  <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-black">
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
                  </span>
                )}
                {pr && !pr.done && pr.pct >= 3 && (
                  <div className="absolute inset-x-2 bottom-2 h-1 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-accent" style={{ width: `${pr.pct}%` }} /></div>
                )}
              </div>
              <p className={`mt-2 text-[12px] font-extrabold ${cur ? "text-accent-soft" : "text-muted"}`}>{x.label}</p>
              {!/^Epizoda \d+$/.test(x.title) && <p className="line-clamp-1 text-[14px] font-bold">{x.title}</p>}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** Jedan izvor: tekst addona onakav kakav jest (AIOStreams ga već lijepo složi) */
export function SourceCard({ e, best, active, vlc, onPlay }: { e: Entry; best: boolean; active: boolean; vlc: boolean; onPlay: () => void }) {
  const i = useMemo(() => streamInfo(e.stream), [e.stream]);
  const kind = playKind(e.stream);
  const warn = !vlc && kind === "direct" ? browserWarning(e.stream) : null;
  const disabled = kind === "torrent";
  const name = (e.stream.name ?? e.addon).trim();
  const body = (e.stream.description ?? e.stream.title ?? "").trim();
  const bytes = e.stream.behaviorHints?.videoSize;
  const tags = [best && "Najbolje", vlc && (usesInfuse() ? "Infuse" : "VLC"), kind === "youtube" && "YouTube", kind === "external" && "Vanjska stranica", disabled && "Torrent bez debrida"].filter(Boolean) as string[];

  return (
    <li>
      <button
        onClick={onPlay}
        disabled={disabled}
        aria-label={`Pusti ${summary(i)}`}
        className={`block w-full rounded-2xl px-4 py-4 text-left transition active:scale-[0.985] md:py-3.5 md:backdrop-blur-2xl ${active ? "bg-accent/25 ring-[1.5px] ring-accent" : "bg-[#141418] active:bg-[#1c1c21] md:bg-white/[.09] md:ring-1 md:ring-white/[.06] md:active:bg-white/[.14]"} ${disabled ? "opacity-50" : ""}`}
      >
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 whitespace-pre-line text-[17px] font-extrabold leading-snug md:text-[15px]">{name}</p>
          {tags.map((t) => (
            <span key={t} className={`shrink-0 rounded-md px-1.5 py-[2px] text-[10px] font-black uppercase tracking-wide ${t === "Najbolje" ? "bg-accent text-white" : "bg-white/15 text-fg/80"}`}>{t}</span>
          ))}
        </div>
        {body && <p className="mt-1 whitespace-pre-line break-words text-[15px] font-bold leading-[1.6] tracking-[.01em] text-fg/80 md:text-[13.5px] md:font-semibold md:leading-[1.55] md:tracking-normal md:text-fg/85">{body}</p>}
        {bytes ? <span className="mt-2.5 inline-block rounded-lg bg-white/10 px-2.5 py-1 text-[13px] font-black uppercase md:rounded-md md:bg-black/55 md:px-2 md:py-[3px] md:text-[11px] tracking-wide text-fg/90">Veličina {fmtBytes(bytes)}</span> : null}
        {warn && <p className="mt-2 text-[12px] font-semibold text-gold">{warn}</p>}
      </button>
    </li>
  );
}

export function fmtBytes(b: number) {
  const gb = b / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`;
}
