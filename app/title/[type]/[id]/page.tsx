import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { findByImdb, hasTmdb } from "@/lib/tmdb";
import { getMeta } from "@/lib/addons/catalog";
import type { Video } from "@/lib/addons/types";
import { ResumeButton } from "./ResumeButton";

export const dynamic = "force-dynamic";

function watchHref(type: string, metaId: string, videoId: string) {
  return `/watch/${encodeURIComponent(type)}/${encodeURIComponent(metaId)}?v=${encodeURIComponent(videoId)}`;
}

export default async function TitlePage({
  params,
  searchParams,
}: {
  params: Promise<{ type: string; id: string }>;
  searchParams: Promise<{ s?: string }>;
}) {
  const { type, id } = await params;
  const { s } = await searchParams;
  const realId = decodeURIComponent(id);
  if (hasTmdb() && realId.startsWith("tt")) {
    const tmdbId = await findByImdb(realId).catch(() => null);
    if (tmdbId) redirect(`/drama/${tmdbId}`);
  }
  const meta = await getMeta(decodeURIComponent(type), decodeURIComponent(id));
  if (!meta) notFound();

  const videos = (meta.videos ?? []).filter((v) => v.season !== undefined || v.episode !== undefined);
  const seasons = [...new Set(videos.map((v) => v.season ?? 1))].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));
  const season = s ? Number(s) : seasons.find((x) => x !== 0) ?? seasons[0];
  const episodes = videos.filter((v) => (v.season ?? 1) === season).sort((a, b) => (a.episode ?? 0) - (b.episode ?? 0));
  const firstVideo: Video | undefined = episodes[0];
  const isSeries = meta.type === "series" || videos.length > 0;

  return (
    <div>
      <section className="relative min-h-[60vh]">
        {meta.background && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={meta.background} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/70 to-bg/20" />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-8 px-4 pb-10 pt-28 md:flex-row md:px-8">
          {meta.poster && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={meta.poster} alt={meta.name} className="mx-auto w-48 shrink-0 self-start rounded-xl ring-1 ring-border md:mx-0 md:w-60" />
          )}
          <div className="max-w-3xl space-y-4">
            <h1 className="text-3xl font-extrabold md:text-5xl">{meta.name}</h1>
            <p className="text-sm text-muted">
              {[meta.releaseInfo, meta.runtime, meta.country, meta.imdbRating && `★ ${meta.imdbRating}`].filter(Boolean).join(" · ")}
            </p>
            {meta.genres && (
              <div className="flex flex-wrap gap-2">
                {meta.genres.map((g) => (
                  <span key={g} className="rounded-full border border-border px-3 py-0.5 text-xs">{g}</span>
                ))}
              </div>
            )}
            {meta.description && <p className="text-fg/90 md:text-lg">{meta.description}</p>}
            {meta.cast && meta.cast.length > 0 && (
              <p className="text-sm text-muted">
                <span className="text-fg">Glumci:</span> {meta.cast.slice(0, 8).join(", ")}
              </p>
            )}
            <div className="flex flex-wrap gap-3 pt-2">
              <ResumeButton
                metaId={meta.id}
                fallbackHref={watchHref(meta.type, meta.id, isSeries && firstVideo ? firstVideo.id : meta.id)}
              />
            </div>
          </div>
        </div>
      </section>

      {isSeries && (
        <section className="mx-auto max-w-7xl px-4 md:px-8">
          <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-border pb-3">
            {seasons.map((n) => (
              <Link
                key={n}
                href={`?s=${n}`}
                scroll={false}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm ${n === season ? "bg-fg text-bg font-semibold" : "bg-surface-2 hover:bg-border"}`}
              >
                {n === 0 ? "Posebno" : `Sezona ${n}`}
              </Link>
            ))}
          </div>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {episodes.map((v) => (
              <li key={v.id}>
                <Link href={watchHref(meta.type, meta.id, v.id)} className="group flex gap-3 rounded-lg p-2 hover:bg-surface">
                  <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-md bg-surface-2">
                    {v.thumbnail && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={v.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" />
                    )}
                    <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 text-xs">E{v.episode}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-1 text-sm font-medium group-hover:text-accent-soft">{v.name ?? v.title ?? `Epizoda ${v.episode}`}</p>
                    {v.released && <p className="text-xs text-muted">{new Date(v.released).toLocaleDateString("hr-HR")}</p>}
                    {(v.overview ?? v.description) && <p className="mt-1 line-clamp-2 text-xs text-muted">{v.overview ?? v.description}</p>}
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
