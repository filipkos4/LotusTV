"use client";

import { useEffect, useState } from "react";
import { continueWatching } from "@/lib/progress";
import { findByImdb, getTv, hasTmdb, type TvListItem } from "@/lib/tmdb";
import { tvToPoster } from "@/lib/mappers";
import { Rail } from "./Rail";
import { PosterCard } from "./cards";

/** Preporuke za seriju koju si zadnju gledao (null ako ih nema dovoljno) */
export async function loadBecause(): Promise<{ name: string; items: TvListItem[] } | null> {
  const last = continueWatching().find((e) => e.type === "series");
  if (!last || !hasTmdb()) return null;
  const id = last.metaId.startsWith("tmdb:") ? Number(last.metaId.slice(5)) : /^tt\d+$/.test(last.metaId) ? await findByImdb(last.metaId) : null;
  if (!id) return null;
  const tv = await getTv(id);
  const items = (tv.recommendations?.results.length ? tv.recommendations.results : tv.similar?.results ?? []).filter((t) => t.poster_path).slice(0, 16);
  return items.length >= 3 ? { name: tv.name, items } : null;
}

/** "Zato što gledaš X": preporuke za seriju koju si zadnju gledao */
export function BecauseYouWatched() {
  const [data, setData] = useState<{ name: string; items: TvListItem[] } | null>(null);
  useEffect(() => {
    let off = false;
    loadBecause().then((d) => { if (!off && d) setData(d); }).catch(() => {});
    return () => { off = true; };
  }, []);
  if (!data) return null;
  return (
    <Rail title={`Zato što gledaš ${data.name}`}>
      {data.items.map((t) => <PosterCard key={t.id} item={tvToPoster(t)} />)}
    </Rail>
  );
}
