"use client";

import { useEffect, useState } from "react";
import { Rail } from "./Rail";
import { PosterCard } from "./cards";
import { ScheduleCard } from "./ScheduleCard";
import { getSchedule, type ScheduleItem } from "@/lib/notify";
import { readList, type ListItem } from "@/lib/mylist";
import { dramaHref } from "@/lib/mappers";
import { img } from "@/lib/tmdb";

/** Nove i nadolazeće epizode serija koje pratiš (gledane zadnja 4 mjeseca + Moja lista) */
export function FollowingRail() {
  const [items, setItems] = useState<{ x: ScheduleItem; fresh: boolean }[]>([]);
  useEffect(() => {
    let alive = true;
    // nakon prvog prikaza početne, da ne usporava otvaranje
    const t = setTimeout(() => {
      getSchedule()
        .then(({ recent, upcoming }) => {
          if (!alive) return;
          const soon = new Date(Date.now() + 8 * 864e5).toISOString().slice(0, 10);
          setItems([...recent.map((x) => ({ x, fresh: true })), ...upcoming.filter((x) => x.date <= soon).map((x) => ({ x, fresh: false }))]);
        })
        .catch(() => {});
    }, 600);
    return () => { alive = false; clearTimeout(t); };
  }, []);
  if (!items.length) return null;
  return (
    <Rail title="Nove epizode" href="/my-list/">
      {items.map(({ x, fresh }) => <ScheduleCard key={`${fresh ? "r" : "u"}${x.tvId}`} x={x} fresh={fresh} />)}
    </Rail>
  );
}

/** Moja lista na početnoj */
export function MyListRail() {
  const [list, setList] = useState<ListItem[]>([]);
  useEffect(() => {
    const f = () => setList([...readList()].sort((a, b) => b.addedAt - a.addedAt));
    f();
    window.addEventListener("lotus:mylist", f);
    return () => window.removeEventListener("lotus:mylist", f);
  }, []);
  if (!list.length) return null;
  return (
    <Rail title="Moja lista" href="/my-list/">
      {list.slice(0, 30).map((x) => (
        <PosterCard
          key={x.id}
          item={{ href: dramaHref(x.id), title: x.title, poster: x.poster?.startsWith("/") ? img(x.poster, "w342") : x.poster, year: x.year, rating: x.rating }}
        />
      ))}
    </Rail>
  );
}
