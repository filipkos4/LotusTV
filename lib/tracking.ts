"use client";

import { isWatched, readProgress, removeSeries, type ProgressEntry } from "./progress";
import { readList, toggleList, type ListItem } from "./mylist";
import { readCached } from "./storeCache";

/**
 * Praćenje serija: status, pogledane epizode i ocjena.
 * Ako je spojen Simkl (lib/simkl.ts), promjene se same šalju na tvoj Simkl račun.
 */
export type Status = "watching" | "plan" | "hold" | "completed" | "dropped";

export const STATUSES: { id: Status; label: string; color: string }[] = [
  { id: "watching", label: "Gledam", color: "#22c55e" },
  { id: "completed", label: "Pogledano", color: "#3b82f6" },
  { id: "plan", label: "Želim gledati", color: "#a855f7" },
  { id: "hold", label: "Na čekanju", color: "#f59e0b" },
  { id: "dropped", label: "Odustao", color: "#ef4444" },
];
export const statusInfo = (s?: Status) => STATUSES.find((x) => x.id === s);

export interface Track {
  key: string; // "tmdb:N" (TMDB id serije)
  tmdbId?: number;
  metaId?: string; // id iz povijesti gledanja (tt… ili tmdb:N)
  title: string;
  originalTitle?: string;
  poster?: string;
  backdrop?: string;
  year?: string;
  total?: number; // ukupno epizoda
  status?: Status; // ručno odabran (inače se zaključi iz gledanja)
  eps?: number; // ručno upisan broj epizoda
  score?: number; // 1–10
  updatedAt: number;
}

const KEY = "lotus:track";
const EVT = "lotus:track";

export function readTracks(): Record<string, Track> {
  return readCached<Record<string, Track>>(KEY, () => ({}));
}
function write(all: Record<string, Track>) {
  localStorage.setItem(KEY, JSON.stringify(all));
  window.dispatchEvent(new Event(EVT));
}
export function onTrackChange(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("lotus:progress", cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("lotus:progress", cb); };
}

export const trackKey = (tmdbId: number) => `tmdb:${tmdbId}`;

export function saveTrack(key: string, patch: Partial<Track> & { title?: string }) {
  const all = readTracks();
  const prev = all[key];
  const next = { ...(prev ?? { key, title: patch.title ?? "" }), ...patch, key, updatedAt: Date.now() } as Track;
  for (const k of Object.keys(next) as (keyof Track)[]) if (next[k] === undefined) delete next[k];
  all[key] = next;
  write(all);
  return next;
}

/** "Želim gledati" i Moja lista su isto */
export function setStatus(t: Track, status: Status | undefined) {
  const mine = t.tmdbId != null && readList().some((x) => x.id === t.tmdbId);
  if (t.tmdbId != null && (status === "plan") !== mine) {
    toggleList({ id: t.tmdbId, title: t.title, poster: t.poster, year: t.year });
  }
  return saveTrack(t.key, { status, ...(status === "completed" && t.total ? { eps: t.total } : {}) });
}

/**
 * Potpuno makni seriju iz Biblioteke: status, ocjenu, Moju listu i povijest gledanja
 * (pod svim id-evima serije: tmdb:N i tt…). Inače bi se vratila iz povijesti.
 */
export function removeFromLibrary(t: Pick<Track, "key" | "title"> & { tmdbId?: number; metaId?: string }) {
  const tmdb = t.tmdbId ?? (t.key.startsWith("tmdb:") ? Number(t.key.slice(5)) : undefined);
  const ids = new Set([t.key, t.metaId, tmdb ? trackKey(tmdb) : undefined].filter(Boolean) as string[]);
  const tracks = readTracks();
  const gone = Object.entries(tracks).filter(([k, x]) => ids.has(k) || (x.metaId && ids.has(x.metaId)) || (tmdb != null && x.tmdbId === tmdb));
  for (const [, x] of gone) if (x.metaId) ids.add(x.metaId);
  if (tmdb != null && readList().some((x) => x.id === tmdb)) toggleList({ id: tmdb, title: t.title });
  for (const id of ids) removeSeries(id);
  const rest = { ...tracks };
  for (const [k] of gone) delete rest[k];
  write(rest);
}

export type TrackInfo = { tmdbId: number; metaId: string; title: string; originalTitle?: string; poster?: string; backdrop?: string; year?: string; total?: number };

/**
 * Zapis praćenja za stranicu serije: osvježi podatke serije, a status zaključi iz
 * gledanja ako nije ručno odabran (Moja lista = "Želim gledati").
 */
export function resolveTrack(info: TrackInfo): { track: Track; eps: number; started: boolean; status?: Status; count: number } {
  const key = trackKey(info.tmdbId);
  const all = readTracks();
  let t = all[key];
  // stari zapis pod id-em iz povijesti (tt…) prebaci na TMDB id
  const old = all[info.metaId];
  if (!t && old && old.key !== key) t = saveTrack(key, { ...old, key });
  const fresh = { title: info.title, originalTitle: info.originalTitle, poster: info.poster, backdrop: info.backdrop, year: info.year, total: info.total, tmdbId: info.tmdbId, metaId: info.metaId };
  if (!t || t.total !== info.total || t.metaId !== info.metaId || t.title !== info.title) t = saveTrack(key, { ...fresh, status: t?.status });
  const mine = readList().some((x) => x.id === info.tmdbId);
  const progress = readProgress();
  const eps = watchedEpisodes([info.metaId, key], progress);
  const started = Object.values(progress).some((e) => e.metaId === info.metaId || e.metaId === key);
  const track = t.status || !mine || eps ? t : { ...t, status: "plan" as Status };
  const status = track.status ?? (eps > 0 || started ? (track.total && eps >= track.total ? "completed" : "watching") : undefined);
  return { track, eps, started, status, count: Math.max(track.eps ?? 0, eps) };
}

/** Promjena broja pogledanih epizoda (kao u prozoru za praćenje) */
export function setTrackEps(t: Track, n: number) {
  const v = Math.max(0, t.total ? Math.min(t.total, n) : n);
  return saveTrack(t.key, { eps: v, ...(t.total && v >= t.total && t.status !== "completed" ? { status: "completed" as Status } : {}), ...(v > 0 && (!t.status || t.status === "plan") ? { status: "watching" as Status } : {}) });
}

/** Pogledane epizode iz povijesti (bilo koji id serije) */
export function watchedEpisodes(ids: (string | undefined)[], progress = readProgress()) {
  const set = new Set(ids.filter(Boolean));
  return Object.values(progress).filter((e) => set.has(e.metaId) && isWatched(e)).length;
}

export interface LibEntry {
  key: string;
  title: string;
  poster?: string;
  year?: string;
  status: Status;
  eps: number;
  total?: number;
  score?: number;
  at: number;
  track?: Track;
  progress?: ProgressEntry; // zadnja epizoda
  href: string; // stranica serije
  playHref?: string; // nastavi / sljedeća
  nextLabel?: string;
}

/** Sve serije u biblioteci: ručni statusi + povijest gledanja + Moja lista */
export function library(hrefs: {
  drama: (id: number) => string;
  title: (type: string, id: string) => string;
  watch: (type: string, metaId: string, videoId: string, auto?: boolean) => string;
}): LibEntry[] {
  const progress = readProgress();
  const tracks = readTracks();
  const list: ListItem[] = readList();
  const out = new Map<string, LibEntry>();
  const byMeta = new Map<string, Track>();
  for (const t of Object.values(tracks)) if (t.metaId) byMeta.set(t.metaId, t);

  // zadnja epizoda po seriji
  const last = new Map<string, ProgressEntry>();
  for (const e of Object.values(progress)) {
    const p = last.get(e.metaId);
    if (!p || e.updatedAt > p.updatedAt) last.set(e.metaId, e);
  }

  for (const e of last.values()) {
    const t = byMeta.get(e.metaId) ?? tracks[e.metaId];
    const key = t?.key ?? e.metaId;
    const finished = isWatched(e) && (!e.next || (progress[e.next.videoId] && isWatched(progress[e.next.videoId])));
    const eps = Math.max(t?.eps ?? 0, watchedEpisodes([e.metaId, t?.key], progress));
    const tmdbId = t?.tmdbId ?? (e.metaId.startsWith("tmdb:") ? Number(e.metaId.slice(5)) : undefined);
    const playVideo = isWatched(e) && e.next ? e.next.videoId : e.videoId;
    out.set(key, {
      key,
      title: t?.title || e.name,
      poster: t?.poster ?? e.seriesPoster,
      year: t?.year,
      status: t?.status ?? (finished ? "completed" : "watching"),
      eps,
      total: t?.total,
      score: t?.score,
      at: Math.max(e.updatedAt, t?.updatedAt ?? 0),
      track: t,
      progress: e,
      href: tmdbId ? hrefs.drama(tmdbId) : hrefs.title(e.type, e.metaId),
      playHref: finished ? undefined : hrefs.watch(e.type, e.metaId, playVideo, true),
      nextLabel: isWatched(e) && e.next ? e.next.label : e.label
    });
  }

  const names = new Set([...out.values()].map((x) => x.title.toLowerCase()));
  for (const i of list) {
    const key = trackKey(i.id);
    if (out.has(key) || names.has(i.title.toLowerCase())) continue;
    const t = tracks[key];
    out.set(key, {
      key, title: i.title, poster: i.poster, year: i.year, status: t?.status ?? "plan", eps: t?.eps ?? 0, total: t?.total,
      score: t?.score, at: Math.max(i.addedAt, t?.updatedAt ?? 0), track: t, href: hrefs.drama(i.id),
    });
  }

  // ručno praćene serije koje nisu ni u povijesti ni na listi
  for (const t of Object.values(tracks)) {
    if (!t.status || out.has(t.key) || (t.metaId && out.has(t.metaId))) continue;
    out.set(t.key, {
      key: t.key, title: t.title, poster: t.poster, year: t.year, status: t.status, eps: t.eps ?? 0, total: t.total, score: t.score,
      at: t.updatedAt, track: t, href: t.tmdbId ? hrefs.drama(t.tmdbId) : "#",
    });
  }

  return [...out.values()];
}
