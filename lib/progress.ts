"use client";

// "Nastavi gledati": sprema se lokalno u pregledniku (aplikacija je samo za tebe).
export interface ProgressEntry {
  videoId: string;
  metaId: string;
  type: string;
  name: string;
  poster?: string;
  label?: string; // npr. "S1 E4"
  time: number;
  duration: number;
  updatedAt: number;
}

const KEY = "lotus:progress";

export function readProgress(): Record<string, ProgressEntry> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function saveProgress(e: ProgressEntry) {
  const all = readProgress();
  all[e.videoId] = e;
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function removeProgress(videoId: string) {
  const all = readProgress();
  delete all[videoId];
  localStorage.setItem(KEY, JSON.stringify(all));
}

/** Zadnja epizoda po naslovu, najnovije prvo, samo nedovršene */
export function continueWatching(): ProgressEntry[] {
  const byMeta = new Map<string, ProgressEntry>();
  for (const e of Object.values(readProgress())) {
    const prev = byMeta.get(e.metaId);
    if (!prev || e.updatedAt > prev.updatedAt) byMeta.set(e.metaId, e);
  }
  return [...byMeta.values()]
    .filter((e) => e.duration > 0 && e.time / e.duration < 0.95)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
