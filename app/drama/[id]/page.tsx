import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSeason, getTv, hasTmdb, img, TV_GENRES } from "@/lib/tmdb";
import { personHref, tvToPoster } from "@/lib/mappers";
import { PersonCard, PosterCard } from "@/components/cards";
import { Rail } from "@/components/Rail";
import { NoTmdb } from "@/components/NoTmdb";
import { ReadMore } from "@/components/ReadMore";
import { ResumeButton } from "@/app/title/[type]/[id]/ResumeButton";
import { MyListButton } from "./MyListButton";
import { EpisodeGrid, type EpisodeCardData } from "./EpisodeGrid";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { "Returning Series": "U emitiranju", Ended: "Završena", Canceled: "Otkazana", "In Production": "U produkciji" };
const watch = (metaId: string, videoId: string) =>
  `/watch/series/${encodeURIComponent(metaId)}?v=${encodeURIComponent(videoId)}`;

async function load(id: string) {
  if (!hasTmdb() || !/^\d+$/.test(id)) return null;
  return getTv(id).catch(() => null);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const tv = await load((await params).id);
  return { title: tv?.name ?? "Drama" };
}

export default async function DramaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const { id } = await params;
  if (!hasTmdb()) return <NoTmdb />;
  const tv = await load(id);
  if (!tv) notFound();

  const seasons = tv.seasons.filter((s) => s.episode_count > 0).sort((a, b) => (a.season_number || 999) - (b.season_number || 999));
  const sp = await searchParams;
  const seasonNo = sp.s ? Number(sp.s) : (seasons.find((s) => s.season_number > 0) ?? seasons[0])?.season_number ?? 1;
  const season = await getSeason(tv.id, seasonNo).catch(() => null);

  // ID za addone: IMDb (tt…) ako postoji, inače tmdb:ID
  const metaId = tv.external_ids?.imdb_id || `tmdb:${tv.id}`;
  const episodes: EpisodeCardData[] = (season?.episodes ?? []).map((e) => ({
    videoId: `${metaId}:${e.season_number}:${e.episode_number}`,
    href: watch(metaId, `${metaId}:${e.season_number}:${e.episode_number}`),
    number: e.episode_number,
    title: e.name && !/^Episode \d+$/i.test(e.name) ? e.name : `Epizoda ${e.episode_number}`,
    still: img(e.still_path, "w300") ?? img(tv.backdrop_path, "w300"),
    overview: e.overview,
    runtime: e.runtime,
    airDate: e.air_date,
  }));

  const cast = [...(tv.aggregate_credits?.cast ?? [])]
    .sort((a, b) => (b.total_episode_count ?? 0) - (a.total_episode_count ?? 0) || (a.order ?? 99) - (b.order ?? 99))
    .slice(0, 24);
  const similar = (tv.recommendations?.results.length ? tv.recommendations.results : tv.similar?.results ?? []).slice(0, 20);
  const year = tv.first_air_date?.slice(0, 4);
  const original = tv.original_name && tv.original_name !== tv.name ? tv.original_name : undefined;
  const first = episodes[0];

  return (
    <div>
      {/* Pozadina */}
      <section className="relative">
        <div className="absolute inset-0 h-[75vh] overflow-hidden">
          {tv.backdrop_path && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img(tv.backdrop_path, "original")} alt="" className="h-full w-full animate-kenburns object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-bg via-bg/70 to-bg/10" />
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-transparent" />
        </div>

        <div className="relative mx-auto grid max-w-[1600px] gap-8 px-4 pb-10 pt-[calc(env(safe-area-inset-top)+7rem)] md:grid-cols-[260px_1fr] md:px-10 md:pt-40">
          {tv.poster_path && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img(tv.poster_path, "w500")} alt={tv.name} className="hidden w-full self-start rounded-2xl shadow-2xl shadow-black/60 ring-1 ring-white/10 md:block" />
          )}
          <div className="max-w-3xl animate-fadeup">
            {tv.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img(tv.logo, "w500")} alt={tv.name} className="mb-3 max-h-28 max-w-[85%] object-contain object-left drop-shadow-2xl md:max-h-32" />
            ) : (
              <h1 className="text-4xl font-black tracking-tight md:text-6xl">{tv.name}</h1>
            )}
            {original && <p className="mt-1 text-lg text-fg/70">{original}</p>}

            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              {tv.vote_count && tv.vote_count >= 5 ? (
                <span className="rounded bg-gold px-1.5 py-0.5 text-xs font-black text-black">★ {tv.vote_average?.toFixed(1)}</span>
              ) : null}
              {year && <span>{year}</span>}
              <span className="text-fg/40">•</span>
              <span>{tv.number_of_episodes} epizoda</span>
              {tv.episode_run_time?.[0] ? <><span className="text-fg/40">•</span><span>{tv.episode_run_time[0]} min</span></> : null}
              {tv.status && STATUS[tv.status] && <><span className="text-fg/40">•</span><span>{STATUS[tv.status]}</span></>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {tv.genres.map((g) => (
                <span key={g.id} className="rounded-full border border-white/15 bg-white/5 px-3 py-0.5 text-xs backdrop-blur">{TV_GENRES[g.id] ?? g.name}</span>
              ))}
              {tv.networks?.slice(0, 2).map((n) => (
                <span key={n.id} className="rounded-full bg-white/10 px-3 py-0.5 text-xs text-fg/80">{n.name}</span>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <ResumeButton metaId={metaId} fallbackHref={first?.href ?? "#"} label={first ? "Gledaj E1" : "Gledaj"} />
              <MyListButton item={{ id: tv.id, title: tv.name, poster: img(tv.poster_path, "w342"), year, rating: tv.vote_average }} />
            </div>

            {tv.overview && (
              <div className="mt-6">
                <h2 className="mb-2 text-sm font-bold uppercase tracking-widest text-muted">Sinopsis</h2>
                <ReadMore text={tv.overview} />
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="space-y-12">
        {cast.length > 0 && (
          <Rail title="Glumci">
            {cast.map((c) => (
              <PersonCard
                key={c.id}
                p={{ href: personHref(c.id), name: c.name, photo: img(c.profile_path, "w185"), role: c.roles?.[0]?.character || c.character }}
              />
            ))}
          </Rail>
        )}

        <section className="mx-auto max-w-[1600px] px-4 md:px-10">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold md:text-2xl">Epizode</h2>
            {seasons.length > 1 && (
              <div className="no-scrollbar flex gap-2 overflow-x-auto">
                {seasons.map((s) => (
                  <Link
                    key={s.season_number}
                    href={`?s=${s.season_number}`}
                    scroll={false}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${
                      s.season_number === seasonNo ? "bg-fg text-bg" : "bg-white/5 hover:bg-white/10"
                    }`}
                  >
                    {s.season_number === 0 ? "Posebno" : `Sezona ${s.season_number}`}
                  </Link>
                ))}
              </div>
            )}
          </div>
          {episodes.length ? <EpisodeGrid episodes={episodes} /> : <p className="text-muted">Nema podataka o epizodama.</p>}
        </section>

        {similar.length > 0 && (
          <Rail title="Slične drame">
            {similar.map((t) => <PosterCard key={t.id} item={tvToPoster(t)} />)}
          </Rail>
        )}
      </div>
    </div>
  );
}
