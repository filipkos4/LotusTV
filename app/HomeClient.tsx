"use client";

import { HeroCarousel, type HeroSlide } from "@/components/HeroCarousel";
import { Rail } from "@/components/Rail";
import { PosterCard, TopTenCard } from "@/components/cards";
import { HomeTopBar } from "@/components/HomeTopBar";
import { BecauseYouWatched } from "@/components/BecauseYouWatched";
import { ContinueWatching } from "@/components/ContinueWatching";
import { FollowingRail, MyListRail } from "@/components/HomeExtras";
import { NoTmdb } from "@/components/NoTmdb";
import { HomeSkeleton } from "@/components/Skeleton";
import { homeCatalogs } from "@/lib/addons/catalog";
import { getTv, hasTmdb, homeRows, img, TV_GENRES } from "@/lib/tmdb";
import { dramaHref, metaToPoster, tvToPoster } from "@/lib/mappers";
import { useAsync } from "@/lib/useAsync";
import { useSettings } from "@/lib/settings";
import { clearCache } from "@/lib/http";
import { PullToRefresh } from "@/components/PullToRefresh";
import { useNativeHome } from "@/lib/nativeHome";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

const STATUS: Record<string, string> = { "Returning Series": "U tijeku", Ended: "Završeno", Canceled: "Otkazano", "In Production": "Uskoro", Planned: "Uskoro" };

async function loadHome() {
  const tmdb = hasTmdb();
  const rows = tmdb ? await homeRows().catch(() => []) : [];
  // Hero: 6 najpopularnijih s pozadinskom slikom, s logom i prijevodom opisa
  const top = (rows[0]?.items ?? []).filter((t) => t.backdrop_path).slice(0, 8);
  const details = await Promise.all(top.map((t) => getTv(t.id).catch(() => null)));
  const slides: HeroSlide[] = top.map((t, i) => ({
    href: dramaHref(t.id),
    title: t.name,
    backdrop: img(t.backdrop_path, "w1280"),
    logo: img(details[i]?.logo, "w500"),
    overview: details[i]?.overview ?? t.overview,
    year: t.first_air_date?.slice(0, 4),
    rating: t.vote_average,
    genres: (t.genre_ids ?? []).slice(0, 3).map((g) => TV_GENRES[g]).filter(Boolean),
    poster: img(details[i]?.cleanPoster ?? t.poster_path, "w780"),
    status: STATUS[details[i]?.status ?? ""],
    trailer: details[i]?.trailer,
    metaId: details[i] ? details[i]!.external_ids?.imdb_id || `tmdb:${t.id}` : undefined,
  }));
  return { tmdb, rows, slides };
}

/** Katalozi addona: ne čekaju se, redovi se dodaju kako stižu (najviše ~3 osvježavanja u sekundi) */
function useHomeCatalogs(tick: number) {
  const [catalogs, setCatalogs] = useState<Awaited<ReturnType<typeof homeCatalogs>>>([]);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latest: typeof catalogs = [];
    const flush = () => { timer = undefined; if (alive) setCatalogs(latest); };
    homeCatalogs((rows) => { latest = rows; timer ??= setTimeout(flush, 300); })
      .then((rows) => { latest = rows; clearTimeout(timer); flush(); })
      .catch(() => {});
    return () => { alive = false; clearTimeout(timer); };
  }, [tick]);
  return catalogs;
}

export function HomeClient() {
  const { data: base, loading, reload } = useAsync(loadHome, []);
  const [tick, setTick] = useState(0);
  const catalogs = useHomeCatalogs(tick);
  const data = useMemo(() => (base ? { ...base, catalogs } : undefined), [base, catalogs]);
  const refresh = () => { clearCache(); setTick((n) => n + 1); return reload(); };
  const [{ hiddenRows }] = useSettings();
  const router = useRouter();
  // iOS aplikacija: početna je nativni (SwiftUI) ekran
  const native = useNativeHome(data && data.tmdb ? data : null, { go: (h) => router.push(h), refresh });

  if (native) return <div className="min-h-svh" />;
  if (loading || !data) return <HomeSkeleton />;

  const { tmdb, rows, slides } = data;
  return (
    <PullToRefresh onRefresh={refresh}>
      <HomeTopBar />
      {slides.length > 0 ? <HeroCarousel slides={slides} /> : <div className="h-20" />}
      {!tmdb && <NoTmdb />}
      <div className={`relative z-10 space-y-10 md:space-y-14 ${slides.length ? "mt-4 md:-mt-10" : "mt-6"}`}>
        <ContinueWatching />
        {tmdb && <FollowingRail />}
        {rows.filter((r) => !hiddenRows.includes(r.title)).map((r, i) => (
          <div key={r.title} className="space-y-10 md:space-y-14">
            {i === 0 && r.title === "Popularno sada" ? (
              <Rail title="Top 10 danas">
                {r.items.slice(0, 10).map((t, n) => <TopTenCard key={t.id} rank={n + 1} item={tvToPoster(t)} />)}
              </Rail>
            ) : (
              <Rail title={r.title}>
                {r.items.map((t) => <PosterCard key={t.id} item={tvToPoster(t)} />)}
              </Rail>
            )}
            {i === 0 && <BecauseYouWatched />}
            {i === 0 && <MyListRail />}
          </div>
        ))}
        {catalogs.filter((c) => !hiddenRows.includes(c.title)).map((c) => (
          <Rail key={c.title} title={c.title}>
            {c.items.map((m) => <PosterCard key={m.id} item={metaToPoster(m)} />)}
          </Rail>
        ))}
      </div>
    </PullToRefresh>
  );
}
