"use client";

import { isWatched, readProgress, type ProgressEntry } from "./progress";
import { readTracks } from "./tracking";
import { findByImdb, getTv, img, TV_GENRES } from "./tmdb";

/** Razdoblje: "all" ili godina */
export type Range = "all" | number;

export interface SeriesStat {
  metaId: string;
  name: string;
  poster?: string;
  seconds: number;
  eps: number;
}

export interface WatchStats {
  seconds: number;
  episodes: number;
  series: number;
  completed: number;
  activeDays: number;
  longestStreak: number;
  bestDay?: { date: string; seconds: number };
  months: { label: string; full: string; seconds: number }[];
  weekdays: number[]; // pon … ned (sekunde)
  dayparts: { label: string; seconds: number }[];
  top: SeriesStat[];
  years: number[];
}

const MONTHS = ["Sij", "Velj", "Ožu", "Tra", "Svi", "Lip", "Srp", "Kol", "Ruj", "Lis", "Stu", "Pro"];
const MONTHS_FULL = ["siječanj", "veljača", "ožujak", "travanj", "svibanj", "lipanj", "srpanj", "kolovoz", "rujan", "listopad", "studeni", "prosinac"];
export const WEEKDAYS = ["Pon", "Uto", "Sri", "Čet", "Pet", "Sub", "Ned"];
export const WEEKDAYS_LONG = ["ponedjeljkom", "utorkom", "srijedom", "četvrtkom", "petkom", "subotom", "nedjeljom"];

const watchedSec = (e: ProgressEntry) => Math.max(0, Math.min(e.time, e.duration || e.time));
const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function computeStats(range: Range): WatchStats {
  const all = Object.values(readProgress()).filter((e) => e.updatedAt);
  const years = [...new Set(all.map((e) => new Date(e.updatedAt).getFullYear()))].sort((a, b) => b - a);
  const list = range === "all" ? all : all.filter((e) => new Date(e.updatedAt).getFullYear() === range);

  // mjeseci: zadnjih 12 (ukupno) ili siječanj–prosinac odabrane godine
  const now = new Date();
  const monthKeys: { y: number; m: number }[] = [];
  if (range === "all") {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthKeys.push({ y: d.getFullYear(), m: d.getMonth() });
    }
  } else {
    for (let m = 0; m < 12; m++) monthKeys.push({ y: range, m });
  }
  const months = monthKeys.map(({ y, m }) => ({ label: MONTHS[m], full: `${MONTHS_FULL[m]} ${y}.`, seconds: 0, y, m }));

  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  const dayparts = [
    { label: "Jutro", seconds: 0 },
    { label: "Popodne", seconds: 0 },
    { label: "Večer", seconds: 0 },
    { label: "Noć", seconds: 0 },
  ];
  const days = new Map<string, number>();
  const per = new Map<string, SeriesStat>();
  let seconds = 0;
  let episodes = 0;

  for (const e of list) {
    const s = watchedSec(e);
    seconds += s;
    if (isWatched(e)) episodes++;
    const d = new Date(e.updatedAt);
    const mo = months.find((x) => x.y === d.getFullYear() && x.m === d.getMonth());
    if (mo) mo.seconds += s;
    weekdays[(d.getDay() + 6) % 7] += s;
    const h = d.getHours();
    dayparts[h >= 5 && h < 12 ? 0 : h >= 12 && h < 18 ? 1 : h >= 18 && h < 24 ? 2 : 3].seconds += s;
    const k = dayKey(e.updatedAt);
    days.set(k, (days.get(k) ?? 0) + s);
    const cur = per.get(e.metaId) ?? { metaId: e.metaId, name: e.name, poster: e.seriesPoster ?? e.poster, seconds: 0, eps: 0 };
    cur.seconds += s;
    if (isWatched(e)) cur.eps++;
    if (!cur.poster) cur.poster = e.seriesPoster ?? e.poster;
    per.set(e.metaId, cur);
  }

  // najduži niz uzastopnih dana
  const sorted = [...days.keys()].sort();
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  for (const k of sorted) {
    const t = new Date(`${k}T12:00:00`).getTime();
    run = prev !== null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = t;
  }
  let bestDay: WatchStats["bestDay"];
  for (const [date, s] of days) if (!bestDay || s > bestDay.seconds) bestDay = { date, seconds: s };

  const tracks = Object.values(readTracks());
  const completed = tracks.filter(
    (t) => t.status === "completed" && (range === "all" || new Date(t.updatedAt).getFullYear() === range),
  ).length;

  return {
    seconds,
    episodes,
    series: per.size,
    completed,
    activeDays: days.size,
    longestStreak: longest,
    bestDay,
    months: months.map(({ label, full, seconds }) => ({ label, full, seconds })),
    weekdays,
    dayparts,
    top: [...per.values()].sort((a, b) => b.seconds - a.seconds),
    years,
  };
}

export interface Taste {
  genres: { id: number; name: string; seconds: number }[];
  actors: { id: number; name: string; photo?: string; seconds: number; series: string[] }[];
  backdrop?: string;
}

async function tmdbIdFor(metaId: string): Promise<number | null> {
  if (metaId.startsWith("tmdb:")) return Number(metaId.slice(5).split(":")[0]) || null;
  if (metaId.startsWith("tt")) return findByImdb(metaId).catch(() => null);
  return null;
}

/** Žanrovi i glumci iz TMDB-a, ponderirani vremenom gledanja (najviše 15 serija) */
export async function computeTaste(top: SeriesStat[]): Promise<Taste> {
  const pick = top.slice(0, 15);
  const details = await Promise.all(
    pick.map(async (s) => {
      const id = await tmdbIdFor(s.metaId);
      if (!id) return null;
      return getTv(id).then((tv) => ({ s, tv })).catch(() => null);
    }),
  );
  const genres = new Map<number, number>();
  const actors = new Map<number, Taste["actors"][number]>();
  let backdrop: string | undefined;
  for (const d of details) {
    if (!d) continue;
    const { s, tv } = d;
    if (!backdrop && tv.backdrop_path) backdrop = img(tv.backdrop_path, "w1280");
    for (const g of tv.genres ?? []) genres.set(g.id, (genres.get(g.id) ?? 0) + s.seconds);
    const cast = [...(tv.aggregate_credits?.cast ?? [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).slice(0, 6);
    for (const c of cast) {
      const cur = actors.get(c.id) ?? { id: c.id, name: c.name, photo: img(c.profile_path, "w185"), seconds: 0, series: [] };
      cur.seconds += s.seconds;
      if (!cur.series.includes(s.name)) cur.series.push(s.name);
      actors.set(c.id, cur);
    }
  }
  return {
    genres: [...genres.entries()]
      .map(([id, seconds]) => ({ id, name: TV_GENRES[id] ?? "Ostalo", seconds }))
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 5),
    actors: [...actors.values()].sort((a, b) => b.series.length - a.series.length || b.seconds - a.seconds).slice(0, 10),
    backdrop,
  };
}

export function fmtHours(sec: number) {
  const h = sec / 3600;
  if (h >= 10) return `${Math.round(h)} h`;
  if (h >= 1) return `${h.toFixed(1).replace(".", ",")} h`;
  return `${Math.round(sec / 60)} min`;
}
