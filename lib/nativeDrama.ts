"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { openOrPlay } from "./launch";
import { img, TV_GENRES, type TvFull, type TvListItem, type CastMember } from "./tmdb";
import { continueWatching, isWatched, markWatched, onProgressChange, readProgress, removeProgress, saveProgress } from "./progress";
import { onTrackChange, removeFromLibrary, resolveTrack, saveTrack, setStatus, setTrackEps, STATUSES, statusInfo, type Status } from "./tracking";
import { onSimklChange, simklHref, simklState } from "./simkl";
import { prefetchStreams } from "./addons/api";
import { watchHref } from "./mappers";
import { getSettings } from "./settings";
import { useNativeScreen } from "./nativeScreen";

// Stranica serije kao pravi iOS (SwiftUI) ekran. JS učitava podatke (TMDB, povijest,
// praćenje) i radi sve promjene; nativni ekran prikazuje stanje i javlja radnje.

const STATUS: Record<string, string> = { "Returning Series": "U emitiranju", Ended: "Završena", Canceled: "Otkazana", "In Production": "U produkciji" };

export interface EpisodeCardData {
  videoId: string;
  href: string;
  number: number;
  title: string;
  still?: string;
  overview?: string;
  runtime?: number;
  airDate?: string;
}

export interface DramaInput {
  tv: TvFull;
  metaId: string;
  seasons: { season_number: number }[];
  seasonNo: number;
  seasonLoading: boolean;
  seasonFailed: boolean;
  retrySeason: () => void;
  episodes: EpisodeCardData[];
  cast: CastMember[];
  similar: TvListItem[];
  tint: string | null;
}

interface DramaNav {
  back: () => void;
  go: (href: string) => void;
  replace: (href: string) => void;
}

/** "h s% l%" → #rrggbb */
function hslHex(tint: string | null): string | null {
  const m = tint?.match(/^(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/);
  if (!m) return null;
  const h = Number(m[1]), s = Number(m[2]) / 100, l = Number(m[3]) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return `#${[f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** Gumb "Pusti": nastavak, sljedeća ili prva epizoda */
export function resumeFor(metaId: string, first?: EpisodeCardData) {
  const last = continueWatching().find((e) => e.metaId === metaId);
  if (last) return { label: last.isNext ? `Pusti ${last.label ?? ""}`.trim() : `Nastavi${last.label ? ` ${last.label}` : ""}`, href: watchHref(last.type, last.metaId, last.videoId, true) };
  if (first) return { label: "Pusti E1", href: `${first.href}&auto=1` };
  return null;
}

/** Epizode za nativni popis, s napretkom iz povijesti */
export function episodeStates(list: EpisodeCardData[]) {
  const progress = readProgress();
  const today = new Date();
  return list.map((e) => {
    const p = progress[e.videoId];
    const upcoming = !!e.airDate && new Date(e.airDate) > today;
    const date = e.airDate ? new Date(e.airDate).toLocaleDateString("hr-HR", { day: "numeric", month: "short" }) : null;
    return {
      videoId: e.videoId,
      number: e.number,
      title: e.title,
      still: e.still ?? null,
      overview: e.overview ?? "",
      info: upcoming ? `Izlazi ${date}` : [e.runtime ? `${e.runtime} min` : null, date].filter(Boolean).join(" · "),
      upcoming,
      watched: p ? isWatched(p) : false,
      progress: p?.duration ? Math.min(1, p.time / p.duration) : 0,
    };
  });
}

/** Ručno označi epizodu kao pogledanu (i kad još nije u povijesti) */
export function markEpisode(videoId: string, s: { metaId: string; type: string; name: string; seriesPoster?: string; seasonNo: number; episodes: EpisodeCardData[] }) {
  if (readProgress()[videoId]) return markWatched(videoId);
  const i = s.episodes.findIndex((x) => x.videoId === videoId);
  const e = s.episodes[i], n = s.episodes[i + 1];
  if (!e) return;
  const dur = (e.runtime || 45) * 60;
  saveProgress({
    videoId, metaId: s.metaId, type: s.type, name: s.name, poster: e.still, seriesPoster: s.seriesPoster,
    label: `S${s.seasonNo} E${e.number}`, episodeTitle: e.title, next: n ? { videoId: n.videoId, label: `S${s.seasonNo} E${n.number}` } : undefined,
    time: dur, duration: dur, updatedAt: Date.now(),
  });
}

function buildState(d: DramaInput) {
  const { tv, metaId } = d;
  const year = tv.first_air_date?.slice(0, 4);
  const r = resolveTrack({
    tmdbId: tv.id, metaId, title: tv.name, originalTitle: tv.original_name, poster: img(tv.poster_path, "w342"),
    backdrop: img(tv.backdrop_path, "w780"), year, total: tv.number_of_episodes || undefined,
  });
  const st = statusInfo(r.status);
  const genre = tv.genres[0] ? TV_GENRES[tv.genres[0].id] ?? tv.genres[0].name : null;
  const sk = simklState();
  return {
    id: tv.id,
    metaId,
    title: tv.name,
    original: tv.original_name && tv.original_name !== tv.name ? tv.original_name : null,
    logo: img(tv.logo, "w500") ?? null,
    backdrop: img(tv.backdrop_path, "w1280") ?? img(tv.poster_path, "w780") ?? null,
    poster: img(tv.poster_path, "w500") ?? null,
    tint: hslHex(d.tint),
    rating: tv.vote_count && tv.vote_count >= 5 && tv.vote_average ? tv.vote_average.toFixed(1) : null,
    meta: [year, genre, tv.number_of_episodes ? `${tv.number_of_episodes} ep` : null, tv.episode_run_time?.[0] ? `${tv.episode_run_time[0]} min` : null].filter(Boolean) as string[],
    status: tv.status && STATUS[tv.status] ? STATUS[tv.status] : null,
    returning: tv.status === "Returning Series",
    overview: tv.overview ?? "",
    genres: tv.genres.map((g) => ({ id: g.id, name: TV_GENRES[g.id] ?? g.name })),
    resume: resumeFor(metaId, d.episodes[0]),
    trailer: tv.trailer ? `https://www.youtube.com/watch?v=${tv.trailer}` : null,
    track: {
      status: st?.id ?? null,
      label: st?.label ?? null,
      color: st?.color ?? null,
      manual: Boolean(r.track.status),
      count: r.count,
      total: r.track.total ?? null,
      score: r.track.score ?? null,
      inLibrary: Boolean(st || r.track.score),
    },
    statuses: STATUSES,
    simkl: { connected: sk.connected, url: simklHref(r.track) },
    seasons: d.seasons.map((x) => ({ n: x.season_number, label: x.season_number === 0 ? "Posebno" : `Sezona ${x.season_number}` })),
    season: d.seasonNo,
    seasonLoading: d.seasonLoading,
    seasonFailed: d.seasonFailed,
    episodes: episodeStates(d.episodes),
    cast: d.cast.map((c) => ({ id: c.id, name: c.name, role: c.roles?.[0]?.character || c.character || "", photo: img(c.profile_path, "w185") ?? null })),
    similar: d.similar.map((t) => ({ id: t.id, title: t.name, poster: img(t.poster_path, "w342") ?? null, year: t.first_air_date?.slice(0, 4) ?? "", rating: t.vote_count && t.vote_count >= 5 && t.vote_average ? t.vote_average.toFixed(1) : null })),
    accent: getSettings().accent,
    details: [
      ["Žanr", tv.genres.map((g) => TV_GENRES[g.id] ?? g.name).join(", ")],
      ["Mreža", (tv.networks ?? []).map((n) => n.name).join(", ")],
      ["Prva epizoda", tv.first_air_date ? new Date(tv.first_air_date).toLocaleDateString("hr-HR") : ""],
      ["Epizoda", tv.number_of_episodes ? String(tv.number_of_episodes) : ""],
      ["Status", tv.status ? STATUS[tv.status] ?? tv.status : ""],
    ].filter(([, v]) => v).map(([k, v]) => ({ k, v })),
  };
}

function handle(name: string, value: string | undefined, d: DramaInput, nav: DramaNav) {
  const { tv, metaId } = d;
  const tr = () => resolveTrack({
    tmdbId: tv.id, metaId, title: tv.name, originalTitle: tv.original_name, poster: img(tv.poster_path, "w342"),
    backdrop: img(tv.backdrop_path, "w780"), year: tv.first_air_date?.slice(0, 4), total: tv.number_of_episodes || undefined,
  });
  switch (name) {
    case "back": nav.back(); break;
    case "play": if (value) openOrPlay(value, nav.go); break;
    case "episode": if (value) nav.go(watchHref("series", metaId, value)); break;
    case "seasonRetry": d.retrySeason(); break;
    case "season": if (value) nav.replace(`/drama/?id=${tv.id}&s=${value}`); break;
    case "person": if (value) nav.go(`/person/?id=${value}`); break;
    case "drama": if (value) nav.go(`/drama/?id=${value}`); break;
    case "genre": if (value) nav.go(`/search/?g=${value}`); break;
    case "markWatched":
      if (value) markEpisode(value, { metaId, type: "series", name: tv.name, seriesPoster: img(tv.poster_path, "w342"), seasonNo: d.seasonNo, episodes: d.episodes });
      break;
    case "unmarkWatched": if (value) removeProgress(value); break;
    case "trackStatus": {
      const r = tr();
      setStatus(r.track, (value || undefined) as Status | undefined);
      break;
    }
    case "trackEps": setTrackEps(tr().track, Number(value) || 0); break;
    case "trackScore": saveTrack(tr().track.key, { score: Number(value) || undefined }); break;
    case "trackRemove": removeFromLibrary(tr().track); break;
  }
}

/**
 * iOS aplikacija: stranica serije kao nativni ekran. Vraća true kad je nativni ekran
 * aktivan (tada web stranica ne treba ništa crtati).
 */
export function useNativeDrama(input: DramaInput | null, nav: DramaNav): boolean {
  const ref = useRef({ input, nav });
  ref.current = { input, nav };
  const [version, setVersion] = useState(0);
  // version: ponovno izračunaj kad se promijeni napredak ili praćenje
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const state = useMemo(() => (input ? buildState(input) : null), [input, version]);
  const [native] = useNativeScreen("LotusDrama", state, ({ name, value }) => {
    const cur = ref.current;
    if (cur.input) handle(name, value, cur.input, cur.nav);
  });

  // promjene povijesti, praćenja i Simkla osvježe prikaz
  useEffect(() => {
    if (!native) return;
    const bump = () => setVersion((v) => v + 1);
    const offs = [onProgressChange(bump), onTrackChange(bump), onSimklChange(bump)];
    window.addEventListener("lotus:mylist", bump);
    return () => { offs.forEach((f) => f()); window.removeEventListener("lotus:mylist", bump); };
  }, [native]);

  // "Pusti" kreće odmah: izvori se traže dok gledaš stranicu
  const metaId = input?.metaId;
  const firstEp = input?.episodes[0];
  useEffect(() => {
    if (!native || !metaId) return;
    const href = resumeFor(metaId, firstEp)?.href;
    const v = href ? new URLSearchParams(href.split("?")[1]).get("v") : null;
    if (!v) return;
    const t = setTimeout(() => prefetchStreams("series", v), 600);
    return () => clearTimeout(t);
    // jednom po seriji (i kad stignu epizode), ne pri svakoj promjeni stanja
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native, metaId, firstEp?.href]);

  return native;
}
