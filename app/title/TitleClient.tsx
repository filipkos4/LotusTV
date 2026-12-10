"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { getMeta } from "@/lib/addons/catalog";
import { findByImdb, hasTmdb } from "@/lib/tmdb";
import { dramaHref, titleHref, watchHref } from "@/lib/mappers";
import { useAsync } from "@/lib/useAsync";
import { EpisodeGrid } from "@/components/EpisodeGrid";
import { ReadMore } from "@/components/ReadMore";
import { ResumeButton } from "@/components/ResumeButton";
import { PageSkeleton } from "@/components/Skeleton";

/** Naslov iz addona (npr. Cinemeta). Ako TMDB zna seriju, preusmjerava na bogatiju stranicu drame. */
export function TitleClient() {
  const router = useRouter();
  const sp = useSearchParams();
  const type = sp.get("type") ?? "series";
  const id = sp.get("id") ?? "";
  const sParam = sp.get("s");

  type R = { redirect: string; meta?: undefined } | { redirect?: undefined; meta: Awaited<ReturnType<typeof getMeta>> };
  const { data, loading } = useAsync<R>(async () => {
    if (hasTmdb() && id.startsWith("tt") && type === "series") {
      const tmdbId = await findByImdb(id).catch(() => null);
      if (tmdbId) return { redirect: dramaHref(tmdbId) };
    }
    return { meta: await getMeta(type, id) };
  }, [type, id]);

  useEffect(() => { if (data?.redirect) router.replace(data.redirect); }, [data, router]);

  if (loading || !data || data.redirect) return <PageSkeleton />;
  const meta = data.meta;
  if (!meta) return <p className="px-4 pt-32 text-center text-muted">Naslov nije pronađen.</p>;

  const videos = (meta.videos ?? []).filter((v) => v.season !== undefined || v.episode !== undefined);
  const seasons = [...new Set(videos.map((v) => v.season ?? 1))].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));
  const season = sParam ? Number(sParam) : seasons.find((x) => x !== 0) ?? seasons[0];
  const episodes = videos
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
  const isSeries = meta.type === "series" || videos.length > 0;

  return (
    <div>
      <section className="relative">
        <div className="absolute inset-0 h-[70vh] overflow-hidden">
          {meta.background && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={meta.background} alt="" className="h-full w-full object-cover opacity-60" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/60 to-bg/20" />
        </div>
        <div className="relative mx-auto grid max-w-[1600px] gap-8 px-4 pb-10 pt-[calc(env(safe-area-inset-top)+7rem)] md:grid-cols-[240px_1fr] md:px-10 md:pt-36">
          {meta.poster && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={meta.poster} alt={meta.name} className="hidden w-full rounded-2xl ring-1 ring-white/10 md:block" />
          )}
          <div className="max-w-3xl space-y-4">
            <h1 className="text-4xl font-black tracking-tight md:text-6xl">{meta.name}</h1>
            <p className="text-sm text-fg/70">
              {[meta.releaseInfo, meta.runtime, meta.country, meta.imdbRating && `★ ${meta.imdbRating}`].filter(Boolean).join(" · ")}
            </p>
            {meta.description && <ReadMore text={meta.description} />}
            {meta.cast?.length ? <p className="text-sm text-muted"><span className="text-fg">Glumci:</span> {meta.cast.slice(0, 8).join(", ")}</p> : null}
            <ResumeButton metaId={meta.id} fallbackHref={episodes[0]?.href ?? watchHref(meta.type, meta.id, meta.id)} />
          </div>
        </div>
      </section>
      {isSeries && (
        <section className="mx-auto max-w-[1600px] px-4 md:px-10">
          <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
            {seasons.map((n) => (
              <Link key={n} href={`${titleHref(type, id)}&s=${n}`} replace scroll={false}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm ${n === season ? "bg-fg font-semibold text-bg" : "bg-white/5 hover:bg-white/10"}`}>
                {n === 0 ? "Posebno" : `Sezona ${n}`}
              </Link>
            ))}
          </div>
          <EpisodeGrid episodes={episodes} />
        </section>
      )}
    </div>
  );
}
