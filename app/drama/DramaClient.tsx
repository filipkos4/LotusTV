"use client";

import { stepsBackSkippingWatch } from "@/lib/navTrail";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getSeason, getTv, hasTmdb, img, type Episode, type TvFull as TvDetails } from "@/lib/tmdb";
import { watchHref } from "@/lib/mappers";
import { useAsync } from "@/lib/useAsync";
import { NoTmdb } from "@/components/NoTmdb";
import type { EpisodeCardData } from "@/components/EpisodeGrid";
import { DramaSkeleton } from "@/components/Skeleton";
import { imageTint } from "@/lib/palette";
import { useNativeDrama, type DramaInput } from "@/lib/nativeDrama";

/** Natrag jednom: dvostruki dodir je prije vraćao dva koraka (npr. na epizodu koja se sama pokrene) */
let lastBack = 0;
function goBack(router: { back: () => void; push: (h: string) => void }) {
  const now = Date.now();
  if (now - lastBack < 1200) return;
  lastBack = now;
  // izvori iste serije nisu "natrag": preskoči ih (serija → izvori → serija → natrag = gdje si bio prije)
  const k = stepsBackSkippingWatch();
  if (k === 1) router.back();
  else if (k > 1) window.history.go(-k);
  else router.push("/");
}

export function DramaClient() {
  const sp = useSearchParams();
  const id = sp.get("id") ?? "";
  const sParam = sp.get("s");
  const router = useRouter();

  const tvQ = useAsync(() => (hasTmdb() && /^\d+$/.test(id) ? getTv(id) : Promise.resolve(null)), [id]);
  const tv = tvQ.data;

  const seasons = (tv?.seasons ?? []).filter((s) => s.episode_count > 0).sort((a, b) => (a.season_number || 999) - (b.season_number || 999));
  const seasonNo = sParam ? Number(sParam) : (seasons.find((s) => s.season_number > 0) ?? seasons[0])?.season_number ?? 1;
  // uz epizode se pamti i serija: dok se nova serija učitava, ne prikazuju se epizode prethodne
  const seasonQ = useAsync(
    () => (tv
      ? getSeason(tv.id, seasonNo).then((s) => ({ tvId: tv.id, episodes: s.episodes, failed: false }), () => ({ tvId: tv.id, episodes: [] as Episode[], failed: true }))
      : Promise.resolve(null)),
    [tv?.id, seasonNo],
  );
  const seasonEps = seasonQ.data && tv && seasonQ.data.tvId === tv.id ? seasonQ.data.episodes : [];
  const seasonFailed = Boolean(!seasonQ.loading && seasonQ.data?.failed);

  useEffect(() => { if (tv) document.title = `${tv.name} · LotusTV`; }, [tv]);
  // boja prema seriji
  const [tint, setTint] = useState<string | null>(null);
  useEffect(() => {
    setTint(null);
    if (tv) imageTint(img(tv.backdrop_path ?? tv.poster_path, "w300")).then(setTint);
  }, [tv]);

  // stranica serije je nativni (SwiftUI) ekran
  const nativeInput = useMemo<DramaInput | null>(() => {
    if (!tv) return null;
    const metaId = tv.external_ids?.imdb_id || `tmdb:${tv.id}`;
    return {
      tv,
      metaId,
      seasons,
      seasonNo,
      seasonLoading: seasonQ.loading,
      seasonFailed,
      retrySeason: () => void seasonQ.reload(),
      episodes: episodeCards(tv, metaId, seasonEps),
      cast: topCast(tv),
      similar: similarOf(tv),
      tint,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tv, seasonNo, seasonQ.loading, seasonQ.data, seasonFailed, tint]);
  const native = useNativeDrama(nativeInput, {
    back: () => goBack(router),
    go: (h) => router.push(h),
    replace: (h) => router.replace(h, { scroll: false }),
  });

  if (!hasTmdb()) return <NoTmdb />;
  if (native && tv) return <div className="min-h-svh" />;
  if (tvQ.loading || tv) return <DramaSkeleton />;
  return <p className="px-4 pt-32 text-center text-muted">Drama nije pronađena{tvQ.error ? ` (${tvQ.error.message})` : ""}.</p>;
}

function episodeCards(tv: TvDetails, metaId: string, eps: Episode[]): EpisodeCardData[] {
  return eps.map((e) => {
    const videoId = `${metaId}:${e.season_number}:${e.episode_number}`;
    return {
      videoId,
      href: watchHref("series", metaId, videoId),
      number: e.episode_number,
      title: e.name && !/^Episode \d+$/i.test(e.name) ? e.name : `Epizoda ${e.episode_number}`,
      still: img(e.still_path, "w300") ?? img(tv.backdrop_path, "w300"),
      overview: e.overview,
      runtime: e.runtime,
      airDate: e.air_date,
    };
  });
}

const topCast = (tv: TvDetails) =>
  [...(tv.aggregate_credits?.cast ?? [])]
    .sort((a, b) => (b.total_episode_count ?? 0) - (a.total_episode_count ?? 0) || (a.order ?? 99) - (b.order ?? 99))
    .slice(0, 24);

const similarOf = (tv: TvDetails) => (tv.recommendations?.results.length ? tv.recommendations.results : tv.similar?.results ?? []).slice(0, 20);
