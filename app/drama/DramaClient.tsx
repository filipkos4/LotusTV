"use client";

import { stepsBackSkippingWatch } from "@/lib/navTrail";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getSeason, getTv, hasTmdb, img, TV_GENRES, type Episode, type TvFull as TvDetails } from "@/lib/tmdb";
import { dramaHref, personHref, tvToPoster, watchHref } from "@/lib/mappers";
import { useAsync } from "@/lib/useAsync";
import { PersonCard, PosterGrid } from "@/components/cards";
import { selection, tap } from "@/lib/haptics";
import { NoTmdb } from "@/components/NoTmdb";
import { ReadMore } from "@/components/ReadMore";
import { ResumeButton } from "@/components/ResumeButton";
import { TrackButton } from "@/components/TrackButton";
import { EpisodeGrid, type EpisodeCardData } from "@/components/EpisodeGrid";
import { DramaSkeleton } from "@/components/Skeleton";
import { imageTint } from "@/lib/palette";
import { useHeroTarget } from "@/lib/transition";
import { useNativeDrama, type DramaInput } from "@/lib/nativeDrama";

const STATUS: Record<string, string> = { "Returning Series": "U emitiranju", Ended: "Završena", Canceled: "Otkazana", "In Production": "U produkciji" };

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
  const [tab, setTab] = useState("ep");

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
  const heroRef = useHeroTarget(Boolean(tv));

  // iOS aplikacija: stranica serije je nativni (SwiftUI) ekran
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
  if (tvQ.loading) return <DramaSkeleton />;
  if (!tv) return <p className="px-4 pt-32 text-center text-muted">Drama nije pronađena{tvQ.error ? ` (${tvQ.error.message})` : ""}.</p>;

  // ID za addone: IMDb (tt…) ako postoji, inače tmdb:ID
  const metaId = tv.external_ids?.imdb_id || `tmdb:${tv.id}`;
  const episodes = episodeCards(tv, metaId, seasonEps);
  const cast = topCast(tv);
  const similar = similarOf(tv);
  const year = tv.first_air_date?.slice(0, 4);
  const original = tv.original_name && tv.original_name !== tv.name ? tv.original_name : undefined;
  const first = episodes[0];

  const meta = [year, tv.genres[0] ? TV_GENRES[tv.genres[0].id] ?? tv.genres[0].name : null, tv.number_of_episodes ? `${tv.number_of_episodes} ep` : null, tv.episode_run_time?.[0] ? `${tv.episode_run_time[0]} min` : null].filter(Boolean);
  const tabs = [
    { id: "ep", label: "Epizode", show: true },
    { id: "cast", label: "Glumci", show: cast.length > 0 },
    { id: "more", label: "Slično", show: similar.length > 0 },
  ].filter((t) => t.show);
  const active = tabs.some((t) => t.id === tab) ? tab : "ep";

  return (
    <div className="drama-page relative" style={tint ? ({ "--page": `hsl(${tint})` } as React.CSSProperties) : undefined}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[220vh] bg-[linear-gradient(to_bottom,var(--page)_0,var(--page)_85vh,var(--color-bg)_190vh)]" />
      {/* Velika slika preko cijelog zaslona, naslov i gumbi preko nje (kao Apple TV) */}
      <section className="relative">
        <div className="relative h-[64svh] min-h-[440px] overflow-hidden md:h-[80vh]">
          {tv.backdrop_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img ref={heroRef} src={img(tv.backdrop_path, "original")} alt="" className="h-full w-full animate-kenburns object-cover" />
          ) : tv.poster_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img ref={heroRef} src={img(tv.poster_path, "w780")} alt="" className="h-full w-full scale-110 object-cover blur-2xl" />
          ) : null}
          <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent" />
          <div className="absolute inset-0 bg-[linear-gradient(to_top,var(--page)_0%,color-mix(in_srgb,var(--page)_45%,transparent)_35%,transparent_70%)]" />
          <div className="absolute inset-0 hidden bg-[linear-gradient(to_right,var(--page),color-mix(in_srgb,var(--page)_50%,transparent)_40%,transparent_75%)] md:block" />
        </div>

        <BackButton />

        <div className="relative mx-auto -mt-52 max-w-[1600px] px-5 md:-mt-[22rem] md:px-10">
          <div className="mx-auto max-w-xl animate-fadeup text-center md:mx-0 md:max-w-2xl md:text-left">
            {tv.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img(tv.logo, "w500")} alt={tv.name} className="mx-auto mb-3 max-h-24 max-w-[80%] object-contain drop-shadow-2xl md:mx-0 md:max-h-32 md:object-left" />
            ) : (
              <h1 className="text-[2.4rem] font-black leading-[1.05] tracking-tight drop-shadow-xl md:text-6xl">{tv.name}</h1>
            )}
            {original && <p className="mt-1.5 text-[15px] font-medium text-fg/60">{original}</p>}

            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[14px] font-semibold text-fg/80 md:justify-start">
              {tv.vote_count && tv.vote_count >= 5 ? (
                <span className="flex items-center gap-1 text-gold">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor"><path d="m12 2 3 6.9 7.5.6-5.7 4.9 1.8 7.3L12 17.8 5.4 21.7l1.8-7.3L1.5 9.5 9 8.9z" /></svg>
                  {tv.vote_average?.toFixed(1)}
                </span>
              ) : null}
              {meta.map((m, i) => <span key={i} className="flex items-center gap-2">{(i > 0 || (tv.vote_count ?? 0) >= 5) && <span className="text-fg/30">·</span>}{m}</span>)}
            </div>
            {tv.status && STATUS[tv.status] && (
              <span className={`mt-3 inline-block rounded-full px-3 py-1 text-[12px] font-bold uppercase tracking-wider ${tv.status === "Returning Series" ? "bg-accent/20 text-accent-soft ring-1 ring-accent/40" : "bg-white/10 text-fg/70"}`}>
                {STATUS[tv.status]}
              </span>
            )}

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row md:mt-6">
              <ResumeButton metaId={metaId} fallbackHref={first?.href ?? "#"} label={first ? "Pusti E1" : "Pusti"} className="w-full py-3.5 text-[17px] sm:w-auto" />
              <div className="flex justify-center gap-2.5">
                <TrackButton
                  info={{
                    tmdbId: tv.id, metaId, title: tv.name, originalTitle: tv.original_name, poster: img(tv.poster_path, "w342"),
                    backdrop: img(tv.backdrop_path, "w780"), year, total: tv.number_of_episodes || undefined,
                  }}
                />
                {tv.trailer && (
                  <a
                    href={`https://www.youtube.com/watch?v=${tv.trailer}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-3 font-semibold transition active:scale-95"
                  >
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M10 8.5v7l6-3.5z" /><path d="M3 7.5C3 5.6 4.6 4 6.5 4h11C19.4 4 21 5.6 21 7.5v9c0 1.9-1.6 3.5-3.5 3.5h-11C4.6 20 3 18.4 3 16.5z" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
                    Trailer
                  </a>
                )}
              </div>
            </div>

            {tv.overview && (
              <div className="mt-6 text-left text-[15px] leading-relaxed text-fg/80 lg:hidden">
                <ReadMore text={tv.overview} />
              </div>
            )}

            <div className="mt-4 flex flex-wrap justify-center gap-1.5 md:justify-start lg:hidden">
              {tv.genres.map((g) => (
                <Link key={g.id} href={`/search/?g=${g.id}`} className="rounded-full bg-white/[.07] px-3 py-1 text-[13px] font-semibold text-fg/75 ring-1 ring-white/10">{TV_GENRES[g.id] ?? g.name}</Link>
              ))}
              {tv.networks?.slice(0, 2).map((n) => (
                <span key={n.id} className="rounded-full px-2 py-1 text-[13px] font-semibold text-fg/45">{n.name}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1600px] lg:mt-10 lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-10 lg:px-10 xl:grid-cols-[360px_minmax(0,1fr)]">
      {/* iPad/Mac: lijevi stupac s plakatom i podacima */}
      <aside className="hidden lg:block">
        <div className="sticky top-6 space-y-5">
          {tv.poster_path && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img(tv.poster_path, "w500")} alt="" className="aspect-[2/3] w-full rounded-2xl object-cover shadow-2xl shadow-black/60 ring-1 ring-white/10" />
          )}
          {tv.overview && <div className="text-[15px] leading-relaxed text-fg/80"><ReadMore text={tv.overview} /></div>}
          <dl className="space-y-2 rounded-2xl bg-white/[.05] p-4 text-[14px] ring-1 ring-white/10">
            {[
              ["Žanr", tv.genres.map((g) => TV_GENRES[g.id] ?? g.name).join(", ")],
              ["Mreža", tv.networks?.map((n) => n.name).join(", ")],
              ["Prva epizoda", tv.first_air_date ? new Date(tv.first_air_date).toLocaleDateString("hr-HR") : ""],
              ["Epizoda", tv.number_of_episodes ? String(tv.number_of_episodes) : ""],
              ["Status", tv.status ? STATUS[tv.status] ?? tv.status : ""],
            ].filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4"><dt className="text-fg/50">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
            ))}
          </dl>
        </div>
      </aside>
      <div className="min-w-0">
      {/* Kartice: Epizode / Glumci / Slično */}
      <div className="sticky top-0 z-30 mt-8 border-b border-white/5 bg-[color-mix(in_srgb,var(--page)_85%,transparent)] pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:mt-0 lg:rounded-t-2xl">
        <div className="mx-auto flex max-w-[1600px] gap-6 px-5 md:px-10 lg:px-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => { selection(); setTab(t.id); }}
              className={`relative py-3.5 text-[16px] font-bold transition ${active === t.id ? "text-fg" : "text-fg/45"}`}
            >
              {t.label}
              {active === t.id && <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-accent" />}
            </button>
          ))}
          {active === "ep" && seasons.length > 1 && (
            <label className="relative ml-auto self-center">
              <select
                value={seasonNo}
                onChange={(e) => router.replace(`${dramaHref(tv.id)}&s=${e.target.value}`, { scroll: false })}
                className="appearance-none rounded-full bg-white/10 py-1.5 pl-3.5 pr-8 text-[14px] font-bold outline-none"
              >
                {seasons.map((x) => <option key={x.season_number} value={x.season_number}>{x.season_number === 0 ? "Posebno" : `Sezona ${x.season_number}`}</option>)}
              </select>
              <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
            </label>
          )}
        </div>
      </div>

      <div className="mx-auto mt-5 min-h-[50vh] max-w-[1600px] md:mt-8 lg:[&>section]:px-0">
        {active === "ep" && (
          <section className="px-4 md:px-10">
            {seasonQ.loading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }, (_, i) => <div key={i} className="shimmer h-24 rounded-2xl" />)}
              </div>
            ) : episodes.length ? (
              <EpisodeGrid episodes={episodes} />
            ) : seasonFailed ? (
              <p className="text-muted">
                Epizode se trenutno ne mogu učitati. Provjeri internetsku vezu.{" "}
                <button onClick={() => void seasonQ.reload()} className="font-bold text-fg underline">Pokušaj ponovno</button>
              </p>
            ) : (
              <p className="text-muted">Nema podataka o epizodama.</p>
            )}
          </section>
        )}
        {active === "cast" && (
          <section className="grid grid-cols-3 gap-x-3 gap-y-6 px-4 sm:grid-cols-5 md:grid-cols-6 md:px-10 lg:grid-cols-5 xl:grid-cols-6">
            {cast.map((c) => (
              <PersonCard key={c.id} p={{ href: personHref(c.id), name: c.name, photo: img(c.profile_path, "w185"), role: c.roles?.[0]?.character || c.character }} grid />
            ))}
          </section>
        )}
        {active === "more" && (
          <section className="px-4 md:px-10">
            <PosterGrid items={similar.map((t) => tvToPoster(t))} />
          </section>
        )}
      </div>
      </div>
      </div>
    </div>
  );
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

/** Stakleni gumb za povratak u gornjem lijevom kutu */
function BackButton() {
  const router = useRouter();
  return (
    <div className="absolute left-4 top-[calc(env(safe-area-inset-top)+0.75rem)] z-20 md:hidden">
      <button
        onClick={() => { tap(); goBack(router); }}
        aria-label="Natrag"
        className="glass flex h-10 w-10 items-center justify-center rounded-full active:scale-90"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
      </button>
    </div>
  );
}
