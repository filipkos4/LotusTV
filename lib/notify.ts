"use client";

import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { findByImdb, getTv, hasTmdb, img } from "./tmdb";
import { readProgress } from "./progress";
import { readList } from "./mylist";
import { getSettings } from "./settings";
import { dramaHref } from "./mappers";

// Nove epizode serija koje pratiš: raspored + obavijesti na iPhoneu.
// Serije koje "pratiš" = gledane u zadnja 4 mjeseca + Moja lista.

export interface ScheduleItem {
  tvId: number;
  name: string;
  poster?: string;
  backdrop?: string;
  season: number;
  episode: number;
  title?: string;
  date: string; // YYYY-MM-DD
  href: string;
}

const STATE_KEY = "lotus:notify";
type State = { last: Record<string, string>; announced: Record<string, string>; checkedAt: number };

function readState(): State {
  try { return { last: {}, announced: {}, checkedAt: 0, ...JSON.parse(localStorage.getItem(STATE_KEY) ?? "{}") }; } catch { return { last: {}, announced: {}, checkedAt: 0 }; }
}
const writeState = (s: State) => localStorage.setItem(STATE_KEY, JSON.stringify(s));

const epKey = (s: number, e: number) => `${String(s).padStart(3, "0")}:${String(e).padStart(4, "0")}`;
/** stabilan 31-bitni id obavijesti po seriji i epizodi */
const notifId = (tvId: number, s: number, e: number) => ((tvId * 1009 + s * 10007 + e) % 2147483000) + 1;

/** TMDB id-jevi serija koje pratiš */
async function followed(): Promise<number[]> {
  const ids = new Set<number>();
  const cutoff = Date.now() - 120 * 864e5;
  const metas = new Set(Object.values(readProgress()).filter((e) => e.updatedAt > cutoff && e.type === "series").map((e) => e.metaId));
  for (const m of metas) {
    if (m.startsWith("tmdb:")) ids.add(Number(m.slice(5)));
    else if (m.startsWith("tt")) {
      const id = await findByImdb(m).catch(() => null);
      if (id) ids.add(id);
    }
  }
  for (const i of readList()) ids.add(i.id);
  return [...ids].slice(0, 40);
}

/** Raspored: nadolazeće i nedavno izašle epizode serija koje pratiš */
export async function getSchedule(): Promise<{ upcoming: ScheduleItem[]; recent: ScheduleItem[] }> {
  if (!hasTmdb()) return { upcoming: [], recent: [] };
  const ids = await followed();
  const shows = await Promise.all(ids.map((id) => getTv(id).catch(() => null)));
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 8 * 864e5).toISOString().slice(0, 10);
  const upcoming: ScheduleItem[] = [];
  const recent: ScheduleItem[] = [];
  for (const tv of shows) {
    if (!tv) continue;
    const base = { tvId: tv.id, name: tv.name, poster: img(tv.poster_path, "w342"), backdrop: img(tv.backdrop_path, "w780"), href: dramaHref(tv.id) };
    const n = tv.next_episode_to_air;
    if (n?.air_date && n.air_date >= today) upcoming.push({ ...base, season: n.season_number, episode: n.episode_number, title: n.name, date: n.air_date });
    const l = tv.last_episode_to_air;
    if (l?.air_date && l.air_date >= weekAgo && l.air_date <= today) recent.push({ ...base, season: l.season_number, episode: l.episode_number, title: l.name, date: l.air_date });
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  recent.sort((a, b) => b.date.localeCompare(a.date));
  return { upcoming, recent };
}

const canNotify = () => Capacitor.isNativePlatform();

async function notifyPermission(ask = false): Promise<boolean> {
  if (!canNotify()) return false;
  try {
    let p = await LocalNotifications.checkPermissions();
    if (p.display !== "granted" && ask) p = await LocalNotifications.requestPermissions();
    return p.display === "granted";
  } catch {
    return false;
  }
}

/**
 * Provjeri nove epizode: odmah javi za one koje su izašle od zadnje provjere
 * i zakaži obavijesti za nadolazeće (stižu i kad je aplikacija zatvorena).
 */
export async function checkNewEpisodes(force = false): Promise<{ fresh: number; scheduled: number }> {
  const s = getSettings();
  const state = readState();
  if (!s.notifyNew || !hasTmdb() || !canNotify()) return { fresh: 0, scheduled: 0 };
  if (!force && Date.now() - state.checkedAt < 3 * 3600e3) return { fresh: 0, scheduled: 0 };
  if (!(await notifyPermission(true))) return { fresh: 0, scheduled: 0 };

  const ids = await followed();
  const shows = await Promise.all(ids.map((id) => getTv(id).catch(() => null)));
  const now = new Date();
  const notifications: Parameters<typeof LocalNotifications.schedule>[0]["notifications"] = [];
  let fresh = 0;

  for (const tv of shows) {
    if (!tv) continue;
    const href = dramaHref(tv.id);
    const l = tv.last_episode_to_air;
    if (l) {
      const k = epKey(l.season_number, l.episode_number);
      const prev = state.last[tv.id];
      // već zakazana obavijest "Danas izlazi" za istu epizodu: ne javljaj dvaput
      if (prev && k > prev && state.announced[tv.id] !== k) {
        fresh++;
        notifications.push({
          id: notifId(tv.id, l.season_number, l.episode_number),
          title: tv.name,
          body: `Nova epizoda: S${l.season_number} E${l.episode_number}${l.name && !/^Episode \d+$/i.test(l.name) ? ` · ${l.name}` : ""}`,
          schedule: { at: new Date(Date.now() + 1500) },
          extra: { href },
        });
      }
      state.last[tv.id] = k;
    }
    const n = tv.next_episode_to_air;
    if (n?.air_date) {
      const at = new Date(`${n.air_date}T${String(s.notifyHour).padStart(2, "0")}:00:00`);
      if (at > now) {
        notifications.push({
          id: notifId(tv.id, n.season_number, n.episode_number),
          title: tv.name,
          body: `Danas izlazi S${n.season_number} E${n.episode_number}`,
          schedule: { at, allowWhileIdle: true },
          extra: { href },
        });
        state.announced[tv.id] = epKey(n.season_number, n.episode_number);
      }
    }
  }
  state.checkedAt = Date.now();
  writeState(state);
  if (notifications.length) await LocalNotifications.schedule({ notifications }).catch(() => {});
  return { fresh, scheduled: notifications.length - fresh };
}

/**
 * Postavka obavijesti se promijenila: makni već zakazane obavijesti (inače bi stigle
 * i kad su isključene, ili u staro vrijeme) i, ako su uključene, zakaži ih iznova.
 */
export async function rescheduleNotifications() {
  if (!canNotify()) return;
  try {
    const { notifications } = await LocalNotifications.getPending();
    if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map((n) => ({ id: n.id })) });
  } catch { /* nema dozvole ili nije podržano */ }
  const state = readState();
  state.announced = {};
  writeState(state);
  if (getSettings().notifyNew) await checkNewEpisodes(true).catch(() => {});
}

export async function testNotification() {
  if (!(await notifyPermission(true))) return false;
  await LocalNotifications.schedule({
    notifications: [{ id: 4242, title: "LotusTV", body: "Obavijesti rade ✓ Javit ću ti kad izađe nova epizoda.", schedule: { at: new Date(Date.now() + 3000) } }],
  });
  return true;
}

/** Dodir na obavijest otvara seriju */
export function onNotificationTap(go: (href: string) => void) {
  if (!canNotify()) return () => {};
  const h = LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
    const href = a.notification.extra?.href;
    if (typeof href === "string") go(href);
  });
  h.catch(() => {});
  return () => { h.then((x) => x.remove()).catch(() => {}); };
}

const DAYS = ["Ned", "Pon", "Uto", "Sri", "Čet", "Pet", "Sub"];

/** "Danas", "Sutra", "Jučer" ili "Pet 12.12." */
export function whenText(date: string) {
  const d = new Date(`${date}T12:00:00`);
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 864e5);
  if (diff === 0) return "Danas";
  if (diff === 1) return "Sutra";
  if (diff === -1) return "Jučer";
  return `${DAYS[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`;
}
