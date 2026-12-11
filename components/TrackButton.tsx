"use client";

import { useEffect, useRef, useState } from "react";
import { TrackSheet } from "./TrackSheet";
import { onTrackChange, readTracks, saveTrack, statusInfo, trackKey, watchedEpisodes, type Track } from "@/lib/tracking";
import { readList } from "@/lib/mylist";
import { readProgress } from "@/lib/progress";
import { success, tap } from "@/lib/haptics";

type Info = { tmdbId: number; metaId: string; title: string; originalTitle?: string; poster?: string; backdrop?: string; year?: string; total?: number };

/** Gumb na stranici serije: status, epizode i ocjena (zamjenjuje "Moja lista") */
export function TrackButton({ info }: { info: Info }) {
  const key = trackKey(info.tmdbId);
  const [track, setTrack] = useState<Track | null>(null);
  const [eps, setEps] = useState(0);
  const [started, setStarted] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const load = () => {
      const all = readTracks();
      let t = all[key];
      // stari zapis pod id-em iz povijesti (tt…) prebaci na TMDB id
      const old = all[info.metaId];
      if (!t && old && old.key !== key) t = saveTrack(key, { ...old, key });
      const fresh = { title: info.title, originalTitle: info.originalTitle, poster: info.poster, backdrop: info.backdrop, year: info.year, total: info.total, tmdbId: info.tmdbId, metaId: info.metaId };
      if (!t || t.total !== info.total || t.metaId !== info.metaId || t.title !== info.title) t = saveTrack(key, { ...fresh, status: t?.status });
      // na Mojoj listi = "Želim gledati"
      const mine = readList().some((x) => x.id === info.tmdbId);
      const w = watchedEpisodes([info.metaId, key]);
      setEps(w);
      setStarted(Object.values(readProgress()).some((e) => e.metaId === info.metaId || e.metaId === key));
      setTrack(t.status || !mine || w ? t : { ...t, status: "plan" });
    };
    load();
    return onTrackChange(load);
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
