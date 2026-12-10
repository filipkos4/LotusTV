"use client";

import { getSettings } from "./settings";

// "Nastavi gledati": sprema se lokalno na uređaju (aplikacija je samo za tebe).
export interface ProgressEntry {
  videoId: string;
  metaId: string;
  type: string;
  name: string;
  poster?: string;
  seriesPoster?: string;
  label?: string; // npr. "S1 E4"
  episodeTitle?: string;
  next?: { videoId: string; label: string };
  time: number;
  duration: number;
  updatedAt: number;
}

/** Stavka u traci "Nastavi gledati" */
export interface ContinueItem extends ProgressEntry {
  /** true: prošla epizoda je pogledana, ovo je sljedeća */
  isNext?: boolean;
}

const KEY = "lotus:progress";
const EVENT = "lotus:progress";

export function readProgress(): Record<string, ProgressEntry> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

function write(all: Record<string, ProgressEntry>) {
  localStorage.setItem(KEY, JSON.stringify(all));
  window.dispatchEvent(new Event(EVENT));
}

export function onProgressChange(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

export function saveProgress(e: ProgressEntry) {
  const all = readProgress();
  all[e.videoId] = { ...all[e.videoId], ...e };
  write(all);
}

export function removeProgress(videoId: string) {
  const all = readProgress();
  delete all[videoId];
  write(all);
}

/** Makni cijelu seriju iz "Nastavi gledati" */
export function removeSeries(metaId: string) {
  const all = readProgress();
  for (const k of Object.keys(all)) if (all[k].metaId === metaId) delete all[k];
  write(all);
}

export function markWatched(videoId: string) {
  const all = readProgress();
  const e = all[videoId];
  if (!e) return;
  const d = e.duration > 0 ? e.duration : 1;
  all[videoId] = { ...e, time: d, duration: d, updatedAt: Date.now() };
  write(all);
}

export function clearProgress() {
  write({});
}

export const isWatched = (e: Pick<ProgressEntry, "time" | "duration">) =>
  e.duration > 0 && (e.time / e.duration) * 100 >= getSettings().cwWatchedAt;

/** Je li epizoda pogledana (za kvačice na popisu epizoda) */
export function watchedState(videoId: string): "watched" | "partial" | null {
  const e = readProgress()[videoId];
  if (!e || e.duration <= 0) return null;
  return isWatched(e) ? "watched" : e.time > 30 ? "partial" : null;
}

/** Zadnja epizoda po seriji, najnovije prvo. Pogledane se zamijene sljedećom epizodom. */
export function continueWatching(): ContinueItem[] {
  const s = getSettings();
  const all = readProgress();
  const byMeta = new Map<string, ProgressEntry>();
  for (const e of Object.values(all)) {
    const prev = byMeta.get(e.metaId);
    if (!prev || e.updatedAt > prev.updatedAt) byMeta.set(e.metaId, e);
  }
  const out: ContinueItem[] = [];
  for (const e of byMeta.values()) {
    if (e.duration <= 0) continue;
    if (!isWatched(e)) out.push(e);
    else if (s.cwShowNext && e.next && !(all[e.next.videoId] && isWatched(all[e.next.videoId]))) {
      const started = all[e.next.videoId];
      out.push({
        ...e,
        ...(started ?? {}),
        videoId: e.next.videoId,
        label: e.next.label,
        episodeTitle: started?.episodeTitle,
        next: started?.next,
        time: started?.time ?? 0,
        duration: started?.duration ?? 0,
        updatedAt: e.updatedAt,
        isNext: true,
      });
    }
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, s.cwMax);
}
