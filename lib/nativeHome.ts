"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { openOrPlay, warmUp } from "./launch";
import { useNativeScreen, type ScreenAction } from "./nativeScreen";
import { continueWatching, markWatched, onProgressChange, removeProgress, removeSeries, type ContinueItem } from "./progress";
import { useSettings } from "./settings";
import { dramaHref, metaToPoster, titleHref, tvToPoster, watchHref } from "./mappers";
import type { PosterItem } from "@/components/cards";
import { findByImdb, getTv, hasTmdb, img, type TvListItem } from "./tmdb";
import { prefetchStreams } from "./addons/api";
import type { MetaPreview } from "./addons/types";
import { getSchedule, whenText, type ScheduleItem } from "./notify";
import { readList, type ListItem } from "./mylist";

export interface HeroSlide {
  href: string;
  title: string;
  backdrop?: string;
  logo?: string;
  overview?: string;
  year?: string;
  rating?: number;
  genres?: string[];
  poster?: string;
  status?: string;
  metaId?: string;
}

/** Nove i nadolazeće (do 8 dana) epizode serija koje pratiš */
async function loadFollowing() {
  const { recent, upcoming } = await getSchedule();
  const soon = new Date(Date.now() + 8 * 864e5).toISOString().slice(0, 10);
  return [...recent.map((x) => ({ x, fresh: true })), ...upcoming.filter((x) => x.date <= soon).map((x) => ({ x, fresh: false }))];
}

/** Moja lista, najnovije prvo */
const sortedList = () => [...readList()].sort((a, b) => b.addedAt - a.addedAt);

/** Preporuke za seriju koju si zadnju gledao (null ako ih nema dovoljno) */
async function loadBecause(): Promise<{ name: string; items: TvListItem[] } | null> {
  const last = continueWatching().find((e) => e.type === "series");
  if (!last || !hasTmdb()) return null;
  const id = last.metaId.startsWith("tmdb:") ? Number(last.metaId.slice(5)) : /^tt\d+$/.test(last.metaId) ? await findByImdb(last.metaId) : null;
  if (!id) return null;
  const tv = await getTv(id);
  const items = (tv.recommendations?.results.length ? tv.recommendations.results : tv.similar?.results ?? []).filter((t) => t.poster_path).slice(0, 16);
  return items.length >= 3 ? { name: tv.name, items } : null;
}

// Početna kao pravi iOS (SwiftUI) ekran. JS skuplja podatke (TMDB, addoni, povijest),
// nativni ekran ih crta i javlja radnje.

interface HomeData {
  rows: { title: string; items: TvListItem[] }[];
  catalogs: { title: string; items: MetaPreview[] }[];
  slides: HeroSlide[];
}

interface Card {
  id: string;
  href: string;
  title: string;
  image: string | null;
  label?: string;
  sub?: string;
  badge?: string;
  badgeAccent?: boolean;
  progress?: number;
  rating?: string;
  rank?: number;
  cw?: { videoId: string; metaId: string; seriesHref: string; playLabel: string; canMark: boolean; markLabel: string; canRestart: boolean };
}
interface Row { id: string; title: string; style: "continue" | "wide" | "top" | "poster"; more?: string; items: Card[] }

const mins = (s: number) => Math.max(1, Math.round(s / 60));

function cwCard(e: ContinueItem): Card {
  const pct = e.duration > 0 ? Math.min(100, (e.time / e.duration) * 100) : 0;
  return {
    id: e.metaId,
    href: watchHref(e.type, e.metaId, e.videoId, true),
    title: e.name,
    image: e.poster ?? null,
    label: e.label,
    sub: e.episodeTitle ?? (e.time > 0 ? undefined : "Nova epizoda"),
    badge: e.isNext ? "Sljedeća" : e.time > 0 && e.duration > 0 ? `Još ${mins(e.duration - e.time)} min` : "Započeto",
    badgeAccent: Boolean(e.isNext),
    progress: Math.max(pct, e.isNext ? 0 : 3) / 100,
    cw: {
      videoId: e.videoId,
      metaId: e.metaId,
      seriesHref: titleHref(e.type, e.metaId),
      playLabel: e.time > 0 ? "Nastavi gledati" : "Pusti",
      canMark: !e.isNext,
      markLabel: `Označi kao pogledano${e.next ? ` (pa ${e.next.label})` : ""}`,
      canRestart: e.time > 0,
    },
  };
}

function scheduleCard(x: ScheduleItem, fresh: boolean): Card {
  return {
    id: `${fresh ? "r" : "u"}${x.tvId}`,
    href: x.href,
    title: x.name,
    image: x.backdrop ?? x.poster ?? null,
    label: `S${x.season} E${x.episode}${x.title && !/^Episode \d+$/i.test(x.title) ? ` · ${x.title}` : ""}`,
    badge: whenText(x.date),
    badgeAccent: fresh,
  };
}

function posterCard(p: PosterItem, key: string | number, rank?: number): Card {
  return {
    id: String(key),
    href: p.href,
    title: p.title,
    image: p.poster ?? null,
    sub: [p.year, p.sub].filter(Boolean).join(" · "),
    rating: p.rating ? p.rating.toFixed(1) : undefined,
    rank,
  };
}

function slideState(s: HeroSlide) {
  const last = s.metaId ? continueWatching().find((e) => e.metaId === s.metaId) : undefined;
  const play = last
    ? { label: last.isNext ? `Pusti ${last.label ?? ""}`.trim() : `Nastavi${last.label ? ` ${last.label}` : ""}`, href: watchHref(last.type, last.metaId, last.videoId, true) }
    : s.metaId ? { label: "Pusti", href: `${watchHref("series", s.metaId, `${s.metaId}:1:1`)}&auto=1` } : null;
  return {
    id: s.href,
    href: s.href,
    title: s.title,
    image: s.poster ?? s.backdrop ?? null,
    backdrop: s.backdrop ?? s.poster ?? null,
    logo: s.logo ?? null,
    line: [s.genres?.[0], s.year].filter(Boolean).join("  ·  "),
    status: s.status ?? null,
    rating: s.rating ? s.rating.toFixed(1) : null,
    overview: s.overview ?? "",
    genres: s.genres ?? [],
    play,
  };
}

interface Extras {
  cw: ContinueItem[];
  following: { x: ScheduleItem; fresh: boolean }[];
  because: { name: string; items: TvListItem[] } | null;
  list: ListItem[];
}

function buildRows(d: HomeData, ex: Extras, hidden: string[], cwShow: boolean): Row[] {
  const rows: Row[] = [];
  if (cwShow && ex.cw.length) rows.push({ id: "cw", title: "Nastavi gledati", style: "continue", items: ex.cw.map(cwCard) });
  if (ex.following.length) rows.push({ id: "following", title: "Nove epizode", style: "wide", more: "/my-list/", items: ex.following.map(({ x, fresh }) => scheduleCard(x, fresh)) });
  d.rows.filter((r) => !hidden.includes(r.title)).forEach((r, i) => {
    if (i === 0 && r.title === "Popularno sada") {
      rows.push({ id: "top10", title: "Top 10 danas", style: "top", items: r.items.slice(0, 10).map((t, n) => posterCard(tvToPoster(t), t.id, n + 1)) });
    } else {
      rows.push({ id: `tmdb:${r.title}`, title: r.title, style: "poster", items: r.items.map((t) => posterCard(tvToPoster(t), t.id)) });
    }
    if (i === 0 && ex.because) rows.push({ id: "because", title: `Zato što gledaš ${ex.because.name}`, style: "poster", items: ex.because.items.map((t) => posterCard(tvToPoster(t), t.id)) });
    if (i === 0 && ex.list.length) {
      rows.push({
        id: "mylist", title: "Moja lista", style: "poster", more: "/my-list/",
        items: ex.list.slice(0, 30).map((x) => posterCard({ href: dramaHref(x.id), title: x.title, poster: x.poster?.startsWith("/") ? img(x.poster, "w342") : x.poster, year: x.year, rating: x.rating }, x.id)),
      });
    }
  });
  d.catalogs.filter((c) => !hidden.includes(c.title)).forEach((c) => {
    rows.push({ id: `addon:${c.title}`, title: c.title, style: "poster", items: c.items.map((m) => posterCard(metaToPoster(m), m.id)) });
  });
  // isti naslov dvaput u jednom redu (addoni) bi zbunio prikaz
  rows.forEach((r) => {
    const seen = new Set<string>();
    r.items = r.items.filter((c) => !seen.has(c.id) && Boolean(seen.add(c.id)));
  });
  return rows.filter((r) => r.items.length);
}

/**
 * iOS aplikacija: početna kao nativni ekran. Vraća true kad je nativni ekran aktivan
 * (tada web stranica ne treba ništa crtati).
 */
export function useNativeHome(data: HomeData | null, nav: { go: (href: string) => void; refresh: () => unknown }): boolean {
  const [settings] = useSettings();
  const [ex, setEx] = useState<Extras>({ cw: [], following: [], because: null, list: [] });
  const [version, setVersion] = useState(0);
  const navRef = useRef(nav);
  navRef.current = nav;
  const hasData = Boolean(data);

  const state = useMemo(() => data && {
    slides: data.slides.map(slideState),
    rows: buildRows(data, ex, settings.hiddenRows, settings.cwShow),
    autoplay: settings.heroAutoplay,
    accent: settings.accent,
  }, [data, ex, settings.hiddenRows, settings.cwShow, settings.heroAutoplay, settings.accent]);

  const resendRef = useRef(() => {});
  const onAction = ({ name, value }: ScreenAction) => {
    switch (name) {
      case "open": if (value) openOrPlay(value, navRef.current.go); break;
      case "refresh":
        // nativni ekran čeka novo stanje: pošalji ga i kad se ništa nije promijenilo
        Promise.resolve(navRef.current.refresh()).finally(() => { setVersion((v) => v + 1); resendRef.current(); });
        break;
      case "cwMark": if (value) markWatched(value); break;
      case "cwRestart": if (value) removeProgress(value); break;
      case "cwRemove": if (value) removeSeries(value); break;
      case "prefetch": {
        const v = value ? new URLSearchParams(value.split("?")[1]).get("v") : null;
        if (v) prefetchStreams("series", v);
        break;
      }
    }
  };
  const [native, resend] = useNativeScreen("LotusHome", state, onAction);
  resendRef.current = resend;

  // Nastavi gledati i Moja lista (lokalno, odmah)
  useEffect(() => {
    if (!native) return;
    const cw = () => setEx((e) => ({ ...e, cw: continueWatching() }));
    const list = () => setEx((e) => ({ ...e, list: sortedList() }));
    cw(); list();
    const off = onProgressChange(cw);
    window.addEventListener("lotus:mylist", list);
    return () => { off(); window.removeEventListener("lotus:mylist", list); };
  }, [native, settings.cwWatchedAt, settings.cwMax, settings.cwShowNext]);

  // nove epizode i preporuke: s mreže, nakon prvog prikaza
  useEffect(() => {
    if (!native || !hasData) return;
    warmUp();
    let alive = true;
    const t = setTimeout(() => {
      loadFollowing().then((following) => alive && setEx((e) => ({ ...e, following }))).catch(() => {});
      loadBecause().then((because) => alive && setEx((e) => ({ ...e, because }))).catch(() => {});
    }, 600);
    return () => { alive = false; clearTimeout(t); };
  }, [native, hasData, version]);

  return native && hasData;
}
