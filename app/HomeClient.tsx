"use client";

import { NoTmdb } from "@/components/NoTmdb";
import { HomeSkeleton } from "@/components/Skeleton";
import { homeCatalogs } from "@/lib/addons/catalog";
import { getTv, hasTmdb, homeRows, img, TV_GENRES } from "@/lib/tmdb";
import { dramaHref } from "@/lib/mappers";
import { useAsync } from "@/lib/useAsync";
import { clearCache } from "@/lib/http";
import { useNativeHome, type HeroSlide } from "@/lib/nativeHome";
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
  const router = useRouter();
  // početnu crta nativni (SwiftUI) ekran; ovdje su samo učitavanje i upute za ključ
  const native = useNativeHome(data?.tmdb ? data : null, { go: (h) => router.push(h), refresh });

  if (native) return <div className="min-h-svh" />;
  if (!loading && data && !data.tmdb) return <NoTmdb />;
  return <HomeSkeleton />;
}
