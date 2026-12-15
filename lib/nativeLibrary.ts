"use client";

import { useRouter } from "next/navigation";
import { openOrPlay } from "./launch";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNativeScreen } from "./nativeScreen";
import { whenText } from "@/components/ScheduleCard";
import { dramaHref, titleHref, watchHref } from "./mappers";
import { getSchedule, type ScheduleItem } from "./notify";
import { onProgressChange } from "./progress";
import { library, onTrackChange, removeFromLibrary, saveTrack, setStatus, setTrackEps, STATUSES, statusInfo, type LibEntry, type Status, type Track } from "./tracking";
import { onSimklChange, simklHref, simklState, syncSimkl } from "./simkl";
import { getSettings } from "./settings";

// Biblioteka kao pravi iOS (SwiftUI) ekran. JS čita povijest, statuse i raspored,
// nativni ekran ih prikazuje i javlja radnje.

const HREFS = { drama: dramaHref, title: titleHref, watch: watchHref };

export const toTrack = (e: LibEntry): Track => ({
  ...(e.track ?? { key: e.key, title: e.title, poster: e.poster, year: e.year, updatedAt: 0 }),
  tmdbId: e.track?.tmdbId ?? (e.key.startsWith("tmdb:") ? Number(e.key.slice(5)) : undefined),
  metaId: e.track?.metaId ?? e.progress?.metaId,
  status: e.status,
});

export function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}

export function ago(at: number) {
  const m = Math.round((Date.now() - at) / 60000);
  if (m < 1) return "upravo";
  if (m < 60) return `prije ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `prije ${h} h`;
  return `prije ${Math.round(h / 24)} d`;
}

const DAYS = ["Ned", "Pon", "Uto", "Sri", "Čet", "Pet", "Sub"];

function schedCard(x: ScheduleItem) {
  const d = new Date(`${x.date}T12:00:00`);
  return {
    id: `${x.tvId}:${x.season}:${x.episode}`,
    href: x.href,
    title: x.name,
    image: x.backdrop ?? x.poster ?? null,
    poster: x.poster ?? null,
    label: `S${x.season} E${x.episode}${x.title && !/^Episode \d+$/i.test(x.title) ? ` · ${x.title}` : ""}`,
    when: whenText(x.date),
    day: String(d.getDate()),
    weekday: DAYS[d.getDay()],
  };
}

function buildState(entries: LibEntry[], sched: { upcoming: ScheduleItem[]; recent: ScheduleItem[] } | null) {
  const s = simklState();
  const eps = entries.reduce((n, e) => n + e.eps, 0);
  const simklText = s.busy ? "Sinkroniziram…" : s.error ? s.error
    : s.pending ? `${s.pending} ${plural(s.pending, "promjena čeka", "promjene čekaju", "promjena čeka")} slanje`
    : s.at ? `Sinkronizirano ${ago(s.at)}` : "Spojeno";
  return {
    entries: entries.map((e) => {
      const st = statusInfo(e.status);
      return {
        key: e.key,
        title: e.title,
        poster: e.poster ?? null,
        backdrop: e.track?.backdrop ?? e.progress?.poster ?? e.poster ?? null,
        year: e.year ?? null,
        status: e.status,
        statusLabel: st?.label ?? "",
        color: st?.color ?? "#888888",
        manual: Boolean(e.track?.status),
        eps: e.eps,
        total: e.total ?? null,
        score: e.score ?? null,
        at: e.at,
        href: e.href,
        playHref: e.playHref ?? null,
        nextLabel: e.nextLabel ?? null,
        simklUrl: s.connected ? simklHref(toTrack(e)) ?? null : null,
      };
    }),
    statuses: STATUSES,
    stats: `${entries.length} ${plural(entries.length, "serija", "serije", "serija")} · ${eps} ${plural(eps, "epizoda", "epizode", "epizoda")} · ${Math.round((eps * 45) / 60)} h`,
    simkl: { connected: s.connected, text: `Simkl · ${simklText}`, busy: s.busy, error: Boolean(s.error) },
    recent: (sched?.recent ?? []).map(schedCard),
    upcoming: (sched?.upcoming ?? []).map(schedCard),
    accent: getSettings().accent,
  };
}

function handle(name: string, key: string | undefined, value: string | undefined, entries: LibEntry[], go: (h: string) => void, reload: () => void) {
  if (name === "open") { if (value) go(value); return; }
  if (name === "simkl") { void syncSimkl({ force: true }); return; }
  if (name === "refresh") { reload(); if (simklState().connected) void syncSimkl({ force: true }); return; }
  const e = entries.find((x) => x.key === key);
  if (!e) return;
  const t = toTrack(e);
  switch (name) {
    case "status": setStatus(t, (value || undefined) as Status | undefined); break;
    case "eps": setTrackEps(t, Math.max(0, Number(value) || 0)); break;
    case "score": saveTrack(t.key, { score: Number(value) || undefined }); break;
    case "remove": removeFromLibrary(t); break;
  }
}

type Sched = { upcoming: ScheduleItem[]; recent: ScheduleItem[] };

/** iOS aplikacija: Biblioteka kao nativni ekran. Vraća true kad je aktivan. */
export function useNativeLibrary(): boolean {
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const [sched, setSched] = useState<Sched | null>(null);
  const data = useRef<LibEntry[]>([]);
  const state = useMemo(() => {
    if (typeof window === "undefined") return null;
    data.current = library(HREFS);
    return buildState(data.current, sched);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, sched]);
  const reloadRef = useRef<() => void>(() => {});
  const [native, resend] = useNativeScreen("LotusLibrary", state, ({ name, key, value }) =>
    handle(name, key, value, data.current, (href) => openOrPlay(href, (h) => router.push(h)), () => reloadRef.current()));

  useEffect(() => {
    if (!native) return;
    let alive = true;
    const bump = () => setVersion((n) => n + 1);
    const loadSched = () => getSchedule().then((s) => { if (alive) setSched(s); }).catch(() => {});
    // povuci za osvježavanje: nativni ekran čeka odgovor, pa ga pošalji i bez promjena
    reloadRef.current = () => { void loadSched().finally(() => { if (alive) { bump(); resend(); } }); };
    void loadSched();
    const offs = [onTrackChange(bump), onProgressChange(bump), onSimklChange(bump)];
    window.addEventListener("lotus:mylist", bump);
    return () => {
      alive = false;
      offs.forEach((f) => f());
      window.removeEventListener("lotus:mylist", bump);
    };
  }, [native, resend]);

  return native;
}
