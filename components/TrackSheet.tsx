"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useHideTabBar } from "@/lib/tabbar";
import { FadeImg } from "./FadeImg";
import { removeFromLibrary, saveTrack, setStatus, STATUSES, type Status, type Track } from "@/lib/tracking";
import { selection, tap } from "@/lib/haptics";
import { simklHref, simklState } from "@/lib/simkl";

/** Donji prozor: status, epizode, ocjena (i Simkl, ako je spojen) */
export function TrackSheet({ track, eps, onClose }: { track: Track; eps: number; onClose: () => void }) {
  useHideTabBar();
  const [t, setT] = useState(track);
  const [count, setCount] = useState(Math.max(track.eps ?? 0, eps));
  const [simkl] = useState(() => simklState().connected);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  // status zaključen iz gledanja vrijedi dok ne odabereš drugi
  const status = t.status ?? track.status;
  const pick = (s: Status) => {
    selection();
    const n = setStatus(t, s);
    setT(n);
    if (n.status === "completed" && n.total) setCount(n.total);
  };
  const setEps = (n: number) => {
    const v = Math.max(0, t.total ? Math.min(t.total, n) : n);
    setCount(v);
    selection();
    setT(saveTrack(t.key, { eps: v, ...(t.total && v >= t.total && t.status !== "completed" ? { status: "completed" as Status } : {}), ...(v > 0 && (!t.status || t.status === "plan") ? { status: "watching" as Status } : {}) }));
  };
  const setScore = (v: number | undefined) => { selection(); setT(saveTrack(t.key, { score: v })); };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div
        className="max-h-[88svh] w-full max-w-lg overflow-y-auto rounded-t-[1.8rem] bg-[#17171c] px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-3 ring-1 ring-white/10 sm:rounded-[1.8rem]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/20" />
        <div className="flex items-center gap-3">
          {t.poster && <FadeImg src={t.poster} alt="" className="h-20 w-14 rounded-xl object-cover" />}
          <div className="min-w-0">
            <p className="line-clamp-2 text-xl font-black leading-tight">{t.title}</p>
            {t.originalTitle && t.originalTitle !== t.title && <p className="truncate text-sm text-muted">{t.originalTitle}</p>}
          </div>
        </div>

        <h3 className="mb-2 mt-6 text-[13px] font-bold uppercase tracking-widest text-muted">Status</h3>
        <div className="grid grid-cols-2 gap-2">
          {STATUSES.map((s) => {
            const on = status === s.id;
            return (
              <button
                key={s.id}
                onClick={() => pick(s.id)}
                className={`flex items-center gap-2.5 rounded-2xl px-3.5 py-3 text-left text-[15px] font-bold transition active:scale-95 ${on ? "bg-white text-black" : "bg-white/[.06] ring-1 ring-white/5"}`}
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                {s.label}
              </button>
            );
          })}
        </div>

        <h3 className="mb-2 mt-6 text-[13px] font-bold uppercase tracking-widest text-muted">Pogledane epizode</h3>
        <div className="flex items-center gap-3 rounded-2xl bg-white/[.06] p-2 ring-1 ring-white/5">
          <button onClick={() => setEps(count - 1)} className="h-11 w-11 rounded-xl bg-white/10 text-2xl font-bold active:scale-90" aria-label="Manje">−</button>
          <div className="flex-1 text-center">
            <span className="text-2xl font-black tabular-nums">{count}</span>
            <span className="text-lg font-bold text-muted"> / {t.total ?? "?"}</span>
          </div>
          <button onClick={() => setEps(count + 1)} className="h-11 w-11 rounded-xl bg-white/10 text-2xl font-bold active:scale-90" aria-label="Više">+</button>
        </div>
        {t.total ? (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, (count / t.total) * 100)}%` }} />
          </div>
        ) : null}

        <h3 className="mb-2 mt-6 flex items-center justify-between text-[13px] font-bold uppercase tracking-widest text-muted">
          <span>Moja ocjena</span>
          {t.score ? <button onClick={() => setScore(undefined)} className="normal-case tracking-normal text-accent-soft">Ukloni</button> : null}
        </h3>
        <div className="grid grid-cols-10 gap-1">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              onClick={() => setScore(n)}
              className={`h-10 rounded-lg text-[15px] font-extrabold tabular-nums transition active:scale-90 ${t.score && n <= t.score ? "bg-gold text-black" : "bg-white/[.06]"}`}
            >
              {n}
            </button>
          ))}
        </div>

        <a
          href={simklHref(t)}
          target="_blank"
          rel="noreferrer"
          onClick={() => tap()}
          className="mt-7 flex items-center gap-3 rounded-2xl bg-white/[.04] p-3.5 ring-1 ring-white/5 active:scale-[0.99]"
        >
          <SimklMark />
          <span className="min-w-0 flex-1">
            <span className="block font-bold">Otvori na Simklu</span>
            <span className="block text-[13px] text-muted">{simkl ? "Promjene se same šalju na tvoj Simkl" : "Spoji Simkl u Postavkama za sinkronizaciju"}</span>
          </span>
          <span className="text-muted">↗</span>
        </a>

        <div className="mt-5 flex gap-2">
          {t.status && (
            <button
              onClick={() => { tap(); setStatus(t, undefined); onClose(); }}
              className="flex-1 rounded-2xl bg-white/[.06] py-3 text-[15px] font-bold text-fg/85 active:bg-white/10"
            >
              Ukloni status
            </button>
          )}
          <button
            onClick={() => {
              if (!confirm(`Maknuti „${t.title}” iz Biblioteke? Briše se i povijest gledanja ove serije na ovom uređaju.`)) return;
              tap();
              removeFromLibrary(t);
              onClose();
            }}
            className="flex-1 rounded-2xl bg-accent/15 py-3 text-[15px] font-bold text-accent-soft active:bg-accent/25"
          >
            Makni iz Biblioteke
          </button>
        </div>
        <button onClick={onClose} className="mt-3 w-full rounded-2xl bg-white py-3.5 text-[17px] font-bold text-black active:scale-[0.98]">Gotovo</button>
      </div>
    </div>,
    document.body,
  );
}

export function SimklMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl bg-[#0b0b0f] ring-1 ring-white/15 ${className}`}>
      <span className="text-[15px] font-black leading-none tracking-tight text-white">S</span>
    </span>
  );
}
