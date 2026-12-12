"use client";

import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useEffect, useRef, useState } from "react";
import { img, TV_GENRES, type TvFull, type TvListItem, type CastMember } from "./tmdb";
import { continueWatching, isWatched, markWatched, onProgressChange, readProgress, removeProgress, saveProgress } from "./progress";
import { onTrackChange, removeFromLibrary, resolveTrack, saveTrack, setStatus, setTrackEps, STATUSES, statusInfo, type Status } from "./tracking";
import { onSimklChange, simklHref, simklState } from "./simkl";
import { prefetchStreams } from "./addons/api";
import { watchHref } from "./mappers";
import { getSettings } from "./settings";
import type { EpisodeCardData } from "@/components/EpisodeGrid";

// Stranica serije kao pravi iOS (SwiftUI) ekran. JS učitava podatke (TMDB, povijest,
// praćenje) i radi sve promjene; nativni ekran prikazuje stanje i javlja radnje.

interface DramaPlugin {
  show(o: { state: string }): Promise<void>;
  update(o: { state: string }): Promise<void>;
  hide(): Promise<void>;
  addListener(event: "action", cb: (d: { name: string; value?: string }) => void): Promise<PluginListenerHandle>;
}

const Native = registerPlugin<DramaPlugin>("LotusDrama");
const hasNativeDrama = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LotusDrama");

const STATUS: Record<string, string> = { "Returning Series": "U emitiranju", Ended: "Završena", Canceled: "Otkazana", "In Production": "U produkciji" };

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

function resumeFor(metaId: string, first?: EpisodeCardData) {
  const last = continueWatching().find((e) => e.metaId === metaId);
  if (last) return { label: last.isNext ? `Pusti ${last.label ?? ""}`.trim() : `Nastavi${last.label ? ` ${last.label}` : ""}`, href: watchHref(last.type, last.metaId, last.videoId, true) };
  if (first) return { label: "Pusti E1", href: `${first.href}&auto=1` };
  return null;
}

function buildState(d: DramaInput, inset: { left: number; bottom: number }) {
  const { tv, metaId } = d;
  const year = tv.first_air_date?.slice(0, 4);
  const r = resolveTrack({
    tmdbId: tv.id, metaId, title: tv.name, originalTitle: tv.original_name, poster: img(tv.poster_path, "w342"),
    backdrop: img(tv.backdrop_path, "w780"), year, total: tv.number_of_episodes || undefined,
  });
  const st = statusInfo(r.status);
  const progress = readProgress();
  const today = new Date();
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
    episodes: d.episodes.map((e) => {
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
    }),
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
    inset,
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
    case "play": if (value) nav.go(value); break;
    case "episode": if (value) nav.go(watchHref("series", metaId, value)); break;
    case "seasonRetry": d.retrySeason(); break;
    case "season": if (value) nav.replace(`/drama/?id=${tv.id}&s=${value}`); break;
    case "person": if (value) nav.go(`/person/?id=${value}`); break;
    case "drama": if (value) nav.go(`/drama/?id=${value}`); break;
    case "genre": if (value) nav.go(`/search/?g=${value}`); break;
    case "markWatched": {
      if (!value) break;
      const e = d.episodes.find((x) => x.videoId === value);
      if (readProgress()[value]) markWatched(value);
      else if (e) {
        const dur = (e.runtime || 45) * 60;
        const n = d.episodes[d.episodes.indexOf(e) + 1];
        saveProgress({ videoId: value, metaId, type: "series", name: tv.name, poster: e.still, seriesPoster: img(tv.poster_path, "w342"), label: `S${d.seasonNo} E${e.number}`, episodeTitle: e.title, next: n ? { videoId: n.videoId, label: `S${d.seasonNo} E${n.number}` } : undefined, time: dur, duration: dur, updatedAt: Date.now() });
      }
      break;
    }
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
  const [native, setNative] = useState(false);
  useEffect(() => setNative(hasNativeDrama()), []);
  const ref = useRef({ input, nav });
  ref.current = { input, nav };
  const [version, setVersion] = useState(0);
  const shown = useRef(false);

  // promjene povijesti, praćenja i Simkla osvježe prikaz
  useEffect(() => {
    if (!native) return;
    const bump = () => setVersion((v) => v + 1);
    const offs = [onProgressChange(bump), onTrackChange(bump), onSimklChange(bump)];
    window.addEventListener("lotus:mylist", bump);
    window.addEventListener("resize", bump);
    const h = Native.addListener("action", ({ name, value }) => {
      const cur = ref.current;
      if (cur.input) handle(name, value, cur.input, cur.nav);
    });
    return () => {
      offs.forEach((f) => f());
      window.removeEventListener("lotus:mylist", bump);
      window.removeEventListener("resize", bump);
      h.then((x) => x.remove()).catch(() => {});
      if (shown.current) { shown.current = false; Native.hide().catch(() => {}); }
    };
  }, [native]);

  useEffect(() => {
    if (!native || !input) return;
    const aside = document.querySelector("aside");
    const left = aside && getComputedStyle(aside).display !== "none" ? Math.round(aside.getBoundingClientRect().width) : 0;
    const state = JSON.stringify(buildState(input, { left, bottom: left ? 0 : 72 }));
    if (!shown.current) {
      shown.current = true;
      Native.show({ state }).catch(() => {});
      // "Pusti" kreće odmah: izvori se traže dok gledaš stranicu
      const href = resumeFor(input.metaId, input.episodes[0])?.href;
      const v = href ? new URLSearchParams(href.split("?")[1]).get("v") : null;
      if (v) setTimeout(() => prefetchStreams("series", v), 600);
    } else {
      Native.update({ state }).catch(() => {});
    }
  }, [native, input, version]);

  return native;
}
