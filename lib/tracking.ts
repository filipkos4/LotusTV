"use client";

import { isWatched, readProgress, type ProgressEntry } from "./progress";
import { readList, toggleList, type ListItem } from "./mylist";

/**
 * Praćenje serija kao na MyDramaList: status, pogledane epizode i ocjena.
 * MyDramaList nema javni API za upis u listu, pa aplikacija vodi popis promjena
 * ("Za MyDramaList") i otvara seriju na MDL-u, gdje ih upišeš jednim dodirom.
 */
export type Status = "watching" | "plan" | "hold" | "completed" | "dropped";

export const STATUSES: { id: Status; label: string; mdl: string; color: string }[] = [
  { id: "watching", label: "Gledam", mdl: "Currently Watching", color: "#22c55e" },
  { id: "completed", label: "Pogledano", mdl: "Completed", color: "#3b82f6" },
  { id: "plan", label: "Želim gledati", mdl: "Plan to Watch", color: "#a855f7" },
  { id: "hold", label: "Na čekanju", mdl: "On Hold", color: "#f59e0b" },
  { id: "dropped", label: "Odustao", mdl: "Dropped", color: "#ef4444" },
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
  mdlUrl?: string;
  synced?: { status?: Status; eps: number; score?: number; at: number };
  updatedAt: number;
}

const KEY = "lotus:track";
const EVT = "lotus:track";

export function readTracks(): Record<string, Track> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; }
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
  mdlPending: boolean;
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
    const eps = t?.eps ?? watchedEpisodes([e.metaId, t?.key], progress);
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
      nextLabel: isWatched(e) && e.next ? e.next.label : e.label,
      mdlPending: false,
    });
  }

  const names = new Set([...out.values()].map((x) => x.title.toLowerCase()));
  for (const i of list) {
    const key = trackKey(i.id);
    if (out.has(key) || names.has(i.title.toLowerCase())) continue;
    const t = tracks[key];
    out.set(key, {
      key, title: i.title, poster: i.poster, year: i.year, status: t?.status ?? "plan", eps: t?.eps ?? 0, total: t?.total,
      score: t?.score, at: Math.max(i.addedAt, t?.updatedAt ?? 0), track: t, href: hrefs.drama(i.id), mdlPending: false,
    });
  }

  // ručno praćene serije koje nisu ni u povijesti ni na listi
  for (const t of Object.values(tracks)) {
    if (!t.status || out.has(t.key) || (t.metaId && out.has(t.metaId))) continue;
    out.set(t.key, {
      key: t.key, title: t.title, poster: t.poster, year: t.year, status: t.status, eps: t.eps ?? 0, total: t.total, score: t.score,
      at: t.updatedAt, track: t, href: t.tmdbId ? hrefs.drama(t.tmdbId) : "#", mdlPending: false,
    });
  }

  for (const e of out.values()) e.mdlPending = mdlPending(e);
  return [...out.values()];
}

/** Je li se nešto promijenilo otkad je zadnji put upisano na MyDramaList */
function mdlPending(e: LibEntry) {
  const s = e.track?.synced;
  if (!s) return true;
  return s.status !== e.status || s.eps !== e.eps || (s.score ?? 0) !== (e.score ?? 0);
}

export function markMdlSynced(e: LibEntry) {
  const tmdbId = e.key.startsWith("tmdb:") ? Number(e.key.slice(5)) : undefined;
  saveTrack(e.key, {
    title: e.title, poster: e.poster, tmdbId, metaId: e.track?.metaId ?? e.progress?.metaId,
    synced: { status: e.status, eps: e.eps, score: e.score, at: Date.now() },
  });
}

/** Stranica serije na MyDramaList (spremljena poveznica ili pretraga) */
export function mdlHref(t: { mdlUrl?: string; title: string; originalTitle?: string }) {
  if (t.mdlUrl) return t.mdlUrl;
  return `https://mydramalist.com/search?q=${encodeURIComponent(t.originalTitle || t.title)}`;
}

export function isMdlUrl(u: string) {
  return /^https:\/\/(www\.|m\.)?mydramalist\.com\/\d+-[\w-]+/i.test(u.trim());
}
