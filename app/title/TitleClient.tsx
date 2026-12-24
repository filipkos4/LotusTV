"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getMeta } from "@/lib/addons/catalog";
import { prefetchStreams } from "@/lib/addons/api";
import type { Meta } from "@/lib/addons/types";
import { findByImdb, hasTmdb } from "@/lib/tmdb";
import { dramaHref, titleHref, watchHref } from "@/lib/mappers";
import { episodeStates, markEpisode, resumeFor, type EpisodeCardData } from "@/lib/nativeDrama";
import { useNativeScreen, type ScreenAction } from "@/lib/nativeScreen";
import { onProgressChange, removeProgress } from "@/lib/progress";
import { openOrPlay } from "@/lib/launch";
import { goBack } from "@/lib/navTrail";
import { getSettings } from "@/lib/settings";
import { useAsync } from "@/lib/useAsync";
import { DramaSkeleton } from "@/components/Skeleton";

const seasonsOf = (meta: Meta) => {
  const videos = (meta.videos ?? []).filter((v) => v.season !== undefined || v.episode !== undefined);
  return { videos, seasons: [...new Set(videos.map((v) => v.season ?? 1))].sort((a, b) => (a || 999) - (b || 999)) };
};

function episodesOf(meta: Meta, season: number): EpisodeCardData[] {
  return seasonsOf(meta).videos
    .filter((v) => (v.season ?? 1) === season)
    .sort((a, b) => (a.episode ?? 0) - (b.episode ?? 0))
    .map((v) => ({
      videoId: v.id,
      href: watchHref(meta.type, meta.id, v.id),
      number: v.episode ?? 0,
      title: v.name ?? v.title ?? `Epizoda ${v.episode}`,
      still: v.thumbnail ?? meta.background,
      overview: v.overview ?? v.description,
      airDate: v.released,
    }));
}

/**
 * Naslov iz addona (npr. Cinemeta): isti nativni ekran kao serija, samo s onim što addon zna
 * (id 0: bez praćenja i sličnih). Ako TMDB zna seriju, preusmjerava na bogatiju stranicu drame.
 */
export function TitleClient() {
  const router = useRouter();
  const sp = useSearchParams();
  const type = sp.get("type") ?? "series";
  const id = sp.get("id") ?? "";
  const sParam = sp.get("s");

  type R = { redirect: string; meta?: undefined } | { redirect?: undefined; meta: Meta | null };
  const { data, loading } = useAsync<R>(async () => {
    if (hasTmdb() && id.startsWith("tt") && type === "series") {
      const tmdbId = await findByImdb(id).catch(() => null);
      if (tmdbId) return { redirect: dramaHref(tmdbId) };
    }
    return { meta: await getMeta(type, id) };
  }, [type, id]);
  useEffect(() => { if (data?.redirect) router.replace(data.redirect); }, [data, router]);

  const [tick, setTick] = useState(0);
  useEffect(() => onProgressChange(() => setTick((n) => n + 1)), []);

  const meta = loading ? null : data?.meta ?? null;
  const view = useMemo(() => {
    if (!meta) return null;
    const { seasons } = seasonsOf(meta);
    const season = sParam ? Number(sParam) : seasons[0] ?? 1;
    const episodes = episodesOf(meta, season);
    const resume = resumeFor(meta.id, episodes[0]) ?? { label: "Pusti", href: watchHref(meta.type, meta.id, meta.id, true) };
    return {
      season, episodes, resume,
      state: {
        id: 0, metaId: meta.id, title: meta.name, original: null, logo: meta.logo ?? null,
        backdrop: meta.background ?? meta.poster ?? null, poster: meta.poster ?? null, tint: null,
        rating: meta.imdbRating ? String(meta.imdbRating) : null,
        meta: [meta.releaseInfo, meta.runtime].filter(Boolean).map(String),
        status: null, returning: false, overview: meta.description ?? "", genres: [], resume, trailer: null,
        track: { status: null, label: null, color: null, manual: false, count: 0, total: null, score: null, inLibrary: false },
        statuses: [], simkl: { connected: false, url: null },
        seasons: seasons.map((n) => ({ n, label: n === 0 ? "Posebno" : `Sezona ${n}` })),
        season, seasonLoading: false, seasonFailed: false,
        episodes: episodeStates(episodes), cast: [], similar: [], accent: getSettings().accent,
        details: ([["Glumci", meta.cast?.slice(0, 8).join(", ")], ["Žanr", meta.genres?.join(", ")], ["Zemlja", meta.country]] as const)
          .flatMap(([k, v]) => (v ? [{ k, v }] : [])),
      },
    };
    // tick: ponovno izračunaj kad se promijeni povijest gledanja
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, sParam, tick]);

  const [native] = useNativeScreen("LotusDrama", view?.state ?? null, ({ name, value }: ScreenAction) => {
    if (!meta || !view) return;
    switch (name) {
      case "back": goBack(router); break;
      case "play": if (value) openOrPlay(value, (h) => router.push(h)); break;
      case "episode": if (value) router.push(watchHref(meta.type, meta.id, value)); break;
      case "season": if (value) router.replace(`${titleHref(type, id)}&s=${value}`, { scroll: false }); break;
      case "markWatched": if (value) markEpisode(value, { metaId: meta.id, type: meta.type, name: meta.name, seriesPoster: meta.poster, seasonNo: view.season, episodes: view.episodes }); break;
      case "unmarkWatched": if (value) removeProgress(value); break;
    }
  });

  // "Pusti" kreće odmah: izvori se traže dok gledaš stranicu
  const playHref = view?.resume.href;
  useEffect(() => {
    if (!native || !playHref) return;
    const q = new URLSearchParams(playHref.split("?")[1]);
    const t = setTimeout(() => prefetchStreams(q.get("type") ?? "series", q.get("v") ?? ""), 600);
    return () => clearTimeout(t);
  }, [native, playHref]);

  if (loading || !data || data.redirect) return <DramaSkeleton />;
  if (!meta) return <p className="px-4 pt-32 text-center text-muted">Naslov nije pronađen.</p>;
  return <div className="min-h-svh" />;
}
