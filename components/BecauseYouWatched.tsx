"use client";

import { useEffect, useState } from "react";
import { continueWatching } from "@/lib/progress";
import { findByImdb, getTv, hasTmdb, type TvListItem } from "@/lib/tmdb";
import { tvToPoster } from "@/lib/mappers";
import { Rail } from "./Rail";
import { PosterCard } from "./cards";

/** "Zato što gledaš X": preporuke za seriju koju si zadnju gledao */
export function BecauseYouWatched() {
  const [data, setData] = useState<{ name: string; items: TvListItem[] } | null>(null);
  useEffect(() => {
    const last = continueWatching().find((e) => e.type === "series");
    if (!last || !hasTmdb()) return;
    let off = false;
    (async () => {
      const id = last.metaId.startsWith("tmdb:") ? Number(last.metaId.slice(5)) : /^tt\d+$/.test(last.metaId) ? await findByImdb(last.metaId) : null;
      if (!id) return;
      const tv = await getTv(id);
      const items = (tv.recommendations?.results.length ? tv.recommendations.results : tv.similar?.results ?? []).filter((t) => t.poster_path).slice(0, 16);
      if (!off && items.length >= 3) setData({ name: tv.name, items });
    })().catch(() => {});
    return () => { off = true; };
  }, []);
  if (!data) return null;
  return (
    <Rail title={`Zato što gledaš ${data.name}`}>
      {data.items.map((t) => <PosterCard key={t.id} item={tvToPoster(t)} />)}
    </Rail>
  );
}
