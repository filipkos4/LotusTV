"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { dramaHref, personHref, titleHref } from "@/lib/mappers";
import { useNativeScreen, type ScreenAction } from "@/lib/nativeScreen";
import { previousIs } from "@/lib/navTrail";
import { plural } from "@/lib/plural";
import { onProgressChange } from "@/lib/progress";
import { useSettings } from "@/lib/settings";
import { computeStats, computeTaste, fmtHours, WEEKDAYS, WEEKDAYS_LONG, type Range, type SeriesStat, type Taste, type WatchStats } from "@/lib/stats";
import { hasTmdb } from "@/lib/tmdb";

// Statistika gledanja: brojke računa lib/stats.ts, crta ih nativni (SwiftUI) ekran (StatsViews.swift)

const WHEN: Record<string, string> = { Jutro: "ujutro", Popodne: "popodne", Večer: "navečer", Noć: "noću" };

function insight(st: WatchStats) {
  const day = WEEKDAYS_LONG[st.weekdays.indexOf(Math.max(...st.weekdays))];
  const part = st.dayparts.reduce((a, b) => (b.seconds > a.seconds ? b : a)).label;
  return `Najviše gledaš ${day}, ${WHEN[part]}.`;
}

function fmtDate(k: string) {
  const [, m, d] = k.split("-");
  return `${Number(d)}.${Number(m)}.`;
}

const series = (s: SeriesStat, max: number) => ({
  title: s.name,
  poster: s.poster ?? null,
  text: `${fmtHours(s.seconds)} · ${s.eps} ep`,
  share: max ? s.seconds / max : 0,
  href: s.metaId.startsWith("tmdb:") ? dramaHref(Number(s.metaId.slice(5))) : titleHref("series", s.metaId),
});
const bar = (label: string, title: string, seconds: number) => ({ label, title, value: Math.round(seconds), text: fmtHours(seconds) });

function buildState(st: WatchStats, taste: Taste | null, range: Range, accent: string) {
  const year = new Date().getFullYear();
  const years = [...new Set([year, ...st.years])].sort((a, b) => b - a);
  const [hours, unit] = fmtHours(st.seconds).split(" ");
  const topGenre = taste?.genres[0]?.seconds ?? 0;
  return {
    ranges: [...years.map((y) => ({ id: String(y), label: String(y) })), { id: "all", label: "Ukupno" }],
    range: String(range),
    empty: st.seconds ? null : range === "all" ? "Još ništa nije pogledano" : `U ${range}. još ništa nije pogledano`,
    backdrop: taste?.backdrop ?? st.top[0]?.poster ?? null,
    hours,
    unit: unit === "h" ? "sati" : "minuta",
    summary: `${st.episodes} ${plural(st.episodes, "epizoda", "epizode", "epizoda")} · ${st.series} ${plural(st.series, "serija", "serije", "serija")}`,
    numbers: [
      { v: String(st.activeDays), k: plural(st.activeDays, "dan gledanja", "dana gledanja", "dana gledanja") },
      { v: String(st.longestStreak), k: `${plural(st.longestStreak, "dan", "dana", "dana")} zaredom` },
      { v: String(st.completed), k: plural(st.completed, "završena serija", "završene serije", "završenih serija") },
      { v: st.bestDay ? fmtHours(st.bestDay.seconds) : "—", k: st.bestDay ? `rekord, ${fmtDate(st.bestDay.date)}` : "rekord u danu" },
    ],
    monthsTitle: range === "all" ? "Zadnjih 12 mjeseci" : "Po mjesecima",
    months: st.months.map((m) => bar(m.label, m.full, m.seconds)),
    weekdays: st.weekdays.map((v, i) => bar(WEEKDAYS[i], WEEKDAYS_LONG[i], v)),
    insight: st.seconds ? insight(st) : "",
    dayparts: st.dayparts.map((d) => ({ label: d.label, percent: st.seconds ? Math.round((d.seconds / st.seconds) * 100) : 0 })),
    top: st.top.slice(0, 5).map((s) => series(s, st.top[0].seconds)),
    genres: (taste?.genres ?? []).map((g) => ({ title: g.name, poster: null, text: fmtHours(g.seconds), share: topGenre ? g.seconds / topGenre : 0, href: null })),
    actors: (taste?.actors ?? []).map((a) => ({ id: a.id, name: a.name, photo: a.photo ?? null, sub: `${a.series.length} ${plural(a.series.length, "serija", "serije", "serija")}` })),
    note: "Računa se iz povijesti gledanja, i sa sinkroniziranih uređaja. Epizoda se broji u danu kad je zadnji put gledana.",
    accent,
  };
}

export function StatsClient() {
  const router = useRouter();
  const [{ accent }] = useSettings();
  const [range, setRange] = useState<Range>(() => new Date().getFullYear());
  const [st, setSt] = useState<WatchStats | null>(null);
  const [taste, setTaste] = useState<Taste | null>(null);

  useEffect(() => {
    const f = () => setSt(computeStats(range));
    f();
    return onProgressChange(f);
  }, [range]);

  // žanrovi i glumci iz TMDB-a: ponovno samo kad se najgledanije stvarno promijeni
  const topKey = st?.top.slice(0, 15).map((s) => `${s.metaId}:${Math.round(s.seconds / 600)}`).join("|");
  useEffect(() => {
    if (!st || !hasTmdb()) return setTaste(null);
    let alive = true;
    computeTaste(st.top).then((t) => alive && setTaste(t)).catch(() => alive && setTaste(null));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topKey]);

  const state = useMemo(() => (st ? buildState(st, taste, range, accent) : null), [st, taste, range, accent]);
  useNativeScreen("LotusStats", state, ({ name, value }: ScreenAction) => {
    switch (name) {
      case "back": if (previousIs("/settings/")) router.back(); else router.replace("/settings/"); break;
      case "range": if (value) setRange(value === "all" ? "all" : Number(value)); break;
      case "open": if (value) router.push(value); break;
      case "person": if (value) router.push(personHref(value)); break;
    }
  });

  return <div className="min-h-svh" />;
}
