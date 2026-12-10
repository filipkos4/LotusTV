"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useHideTabBar } from "@/lib/tabbar";
import { FadeImg } from "./FadeImg";
import { isMdlUrl, mdlHref, saveTrack, setStatus, STATUSES, type Status, type Track } from "@/lib/tracking";
import { selection, tap } from "@/lib/haptics";

/** Donji prozor: status, epizode, ocjena i MyDramaList (kao "Add to List" na MDL-u) */
export function TrackSheet({ track, eps, onClose }: { track: Track; eps: number; onClose: () => void }) {
  useHideTabBar();
  const [t, setT] = useState(track);
  const [count, setCount] = useState(track.eps ?? eps);
  const [link, setLink] = useState(track.mdlUrl ?? "");
  const [linkErr, setLinkErr] = useState(false);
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
  const saveLink = () => {
    if (link && !isMdlUrl(link)) return setLinkErr(true);
    setLinkErr(false);
    tap();
    setT(saveTrack(t.key, { mdlUrl: link.trim() || undefined }));
  };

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

        <div className="mt-7 rounded-2xl bg-white/[.04] p-4 ring-1 ring-white/5">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-[#1e5aa8] px-1.5 py-0.5 text-[11px] font-black text-white">MDL</span>
            <span className="font-bold">MyDramaList</span>
          </div>
          <a
            href={mdlHref(t)}
            target="_blank"
            rel="noreferrer"
            onClick={() => tap()}
            className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-[#1e5aa8] py-3 font-bold text-white active:scale-[0.98]"
          >
            {t.mdlUrl ? "Otvori na MyDramaList" : "Pronađi na MyDramaList"} ↗
          </a>
          <label className="mt-3 block text-[13px] text-muted">Poveznica na seriju (da se ubuduće otvara izravno)</label>
          <div className="mt-1.5 flex gap-2">
            <input
              value={link}
              onChange={(e) => { setLink(e.target.value); setLinkErr(false); }}
              placeholder="https://mydramalist.com/12345-naziv"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              className={`min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2.5 text-sm outline-none ring-1 ${linkErr ? "ring-accent" : "ring-white/10"}`}
            />
            <button onClick={saveLink} className="rounded-xl bg-white/10 px-4 text-sm font-bold active:scale-95">Spremi</button>
          </div>
          {linkErr && <p className="mt-1 text-[13px] text-accent-soft">To nije poveznica na seriju s MyDramaList.</p>}
        </div>

        {t.status && (
          <button
            onClick={() => { tap(); setStatus(t, undefined); onClose(); }}
            className="mt-5 w-full rounded-2xl py-3 text-[15px] font-bold text-accent-soft active:bg-white/5"
          >
            Ukloni status
          </button>
        )}
        <button onClick={onClose} className="mt-3 w-full rounded-2xl bg-white py-3.5 text-[17px] font-bold text-black active:scale-[0.98]">Gotovo</button>
      </div>
    </div>,
    document.body,
  );
}
