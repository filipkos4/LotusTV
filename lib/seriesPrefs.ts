"use client";

// Pamćenje po seriji: izvor, titl, pomak titla, zvuk i uvod.
interface SeriesPrefs {
  addon?: string; // ime addona zadnjeg izvora
  quality?: string;
  bingeGroup?: string;
  subLang?: string; // "off" = bez titla
  subFrom?: string; // izvor odabranog titla: "addon|izvor|grupa"
  subDelayMs?: number;
  audioName?: string; // naziv zvučnog zapisa u VLC-u
  introStart?: number; // s
  introEnd?: number; // s
  outroFromEnd?: number; // s prije kraja (odjavna špica)
}

const KEY = "lotus:series";

function all(): Record<string, SeriesPrefs> {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; }
}

export function getSeriesPrefs(metaId: string): SeriesPrefs {
  return all()[metaId] ?? {};
}

export function setSeriesPrefs(metaId: string, patch: Partial<SeriesPrefs>) {
  const a = all();
  const next = { ...a[metaId], ...patch };
  for (const k of Object.keys(next) as (keyof SeriesPrefs)[]) if (next[k] === undefined || next[k] === null) delete next[k];
  a[metaId] = next;
  localStorage.setItem(KEY, JSON.stringify(a));
  window.dispatchEvent(new Event(KEY)); // za sinkronizaciju
}

export function forgetIntro(metaId: string) {
  setSeriesPrefs(metaId, { introStart: undefined, introEnd: undefined });
}
