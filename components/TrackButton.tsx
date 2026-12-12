"use client";

import { useEffect, useRef, useState } from "react";
import { TrackSheet } from "./TrackSheet";
import { onTrackChange, resolveTrack, statusInfo, trackKey, type Track, type TrackInfo } from "@/lib/tracking";
import { success, tap } from "@/lib/haptics";

type Info = TrackInfo;

/** Gumb na stranici serije: status, epizode i ocjena (zamjenjuje "Moja lista") */
export function TrackButton({ info }: { info: Info }) {
  const key = trackKey(info.tmdbId);
  const [track, setTrack] = useState<Track | null>(null);
  const [eps, setEps] = useState(0);
  const [started, setStarted] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const load = () => {
      const r = resolveTrack(info);
      setEps(r.eps);
      setStarted(r.started);
      setTrack(r.track);
    };
    load();
    return onTrackChange(load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, info.metaId, info.title, info.originalTitle, info.poster, info.backdrop, info.year, info.total, info.tmdbId]);

  const s = track ? statusInfo(track.status ?? (eps > 0 || started ? (track.total && eps >= track.total ? "completed" : "watching") : undefined)) : undefined;
  const count = track ? Math.max(track.eps ?? 0, eps) : 0;
  // kad se status promijeni: "pop" i vibracija
  const prev = useRef<string | undefined | null>(null);
  const [pop, setPop] = useState(0);
  useEffect(() => {
    if (!track) return;
    const id = s?.id;
    if (prev.current !== null && prev.current !== id) { setPop((n) => n + 1); if (id) success(); }
    prev.current = id;
  }, [track, s?.id]);
  if (!track) return null;

  return (
    <>
      <button
        key={pop}
        onClick={() => { tap(); setOpen(true); }}
        className={`${pop ? "pop" : ""} flex items-center gap-2 rounded-full border px-6 py-3 font-semibold transition active:scale-95 ${s ? "border-white/25 bg-white/15" : "border-white/20 bg-white/10 hover:bg-white/20"}`}
      >
        {s ? (
          <>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            {s.label}
            {count > 0 && <span className="text-fg/60">· {count}{track.total ? `/${track.total}` : ""}</span>}
            {track.score ? <span className="text-gold">★ {track.score}</span> : null}
          </>
        ) : (
          <>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            Dodaj u listu
          </>
        )}
      </button>
      {open && <TrackSheet track={{ ...track, status: s?.id }} eps={eps} onClose={() => setOpen(false)} />}
    </>
  );
}
