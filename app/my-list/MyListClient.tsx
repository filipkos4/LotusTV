"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PosterCard, PosterGrid, type PosterItem } from "@/components/cards";
import { Rail } from "@/components/Rail";
import { readList, type ListItem } from "@/lib/mylist";
import { isWatched, onProgressChange, readProgress, type ProgressEntry } from "@/lib/progress";
import { dramaHref, titleHref, watchHref } from "@/lib/mappers";
import { getSchedule, type ScheduleItem } from "@/lib/notify";
import { FadeImg } from "@/components/FadeImg";

type Sort = "recent" | "name" | "added";
type Entry = PosterItem & { key: string; at: number };

/** Serije iz povijesti gledanja: zadnja epizoda po seriji */
function bySeries(all: Record<string, ProgressEntry>) {
  const m = new Map<string, ProgressEntry>();
  for (const e of Object.values(all)) {
    const p = m.get(e.metaId);
    if (!p || e.updatedAt > p.updatedAt) m.set(e.metaId, e);
  }
  return [...m.values()];
}

export function MyListClient() {
  const [list, setList] = useState<ListItem[] | null>(null);
  const [progress, setProgress] = useState<Record<string, ProgressEntry>>({});
  const [sort, setSort] = useState<Sort>("recent");
  const [grid, setGrid] = useState(false);
  const [sched, setSched] = useState<{ upcoming: ScheduleItem[]; recent: ScheduleItem[] } | null>(null);
  useEffect(() => { getSchedule().then(setSched).catch(() => setSched(null)); }, []);

  useEffect(() => {
    const load = () => { setList(readList()); setProgress(readProgress()); };
    load();
    const g = localStorage.getItem("lotus:libGrid");
    if (g) setGrid(g === "1");
    const s = localStorage.getItem("lotus:libSort") as Sort | null;
    if (s) setSort(s);
    return onProgressChange(load);
  }, []);

  const sections = useMemo(() => {
    if (!list) return null;
    const watching: Entry[] = [];
    const done: Entry[] = [];
    const seen = new Set<string>();
    for (const e of bySeries(progress)) {
      const finished = isWatched(e) && (!e.next || (progress[e.next.videoId] && isWatched(progress[e.next.videoId])));
      // TMDB serije: metaId je "tmdb:N" ili "tt…"; obje vode na stranicu serije
      const tmdbId = e.metaId.startsWith("tmdb:") ? e.metaId.slice(5) : null;
      const item: Entry = {
        key: e.metaId,
        href: finished ? (tmdbId ? dramaHref(tmdbId) : titleHref(e.type, e.metaId)) : watchHref(e.type, e.metaId, isWatched(e) && e.next ? e.next.videoId : e.videoId),
        title: e.name,
        poster: e.seriesPoster,
        sub: finished ? "Pogledano" : isWatched(e) && e.next ? `Sljedeća: ${e.next.label}` : `${e.label ?? ""}${e.duration ? ` · ${Math.round((e.time / e.duration) * 100)}%` : ""}`,
        at: e.updatedAt,
      };
      (finished ? done : watching).push(item);
      seen.add(e.name.toLowerCase());
    }
    const plan: Entry[] = list
      .filter((i) => !seen.has(i.title.toLowerCase()))
      .map((i) => ({ key: String(i.id), href: dramaHref(i.id), title: i.title, poster: i.poster, year: i.year, rating: i.rating, at: i.addedAt }));
    const sorter = (a: Entry, b: Entry) => (sort === "name" ? a.title.localeCompare(b.title, "hr") : b.at - a.at);
    return [
      { title: "Gledam", items: watching.sort(sorter), empty: "Ovdje se pojave serije koje gledaš." },
      { title: "Želim gledati", items: plan.sort(sorter), empty: "Na stranici serije dodirni „Moja lista”." },
      { title: "Pogledano", items: done.sort(sorter), empty: "Serije koje dogledaš do kraja." },
    ];
  }, [list, progress, sort]);

  const setS = (s: Sort) => { setSort(s); localStorage.setItem("lotus:libSort", s); };
  const toggleGrid = () => setGrid((g) => { localStorage.setItem("lotus:libGrid", g ? "0" : "1"); return !g; });

  return (
    <div>
      <div className="mx-auto max-w-[1600px] px-4 md:px-10">
        <div className="flex items-center gap-3">
          <h1 className="flex-1 text-[2.6rem] font-black leading-none tracking-tight md:text-5xl">Biblioteka</h1>
          <button onClick={toggleGrid} aria-label="Prikaz" className="rounded-full p-2 active:bg-white/10">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
              {grid ? <path d="M3 5h18v3H3zm0 5.5h18v3H3zM3 16h18v3H3z" /> : <path d="M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z" />}
            </svg>
          </button>
        </div>
        <label className="relative mt-5 inline-block">
          <select value={sort} onChange={(e) => setS(e.target.value as Sort)} className="appearance-none rounded-2xl bg-[#1c1c20] py-3 pl-4 pr-10 text-[15px] font-bold outline-none ring-1 ring-white/5">
            <option value="recent">Zadnje gledano / dodano</option>
            <option value="name">Po nazivu</option>
          </select>
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
        </label>
      </div>

      <div className="mt-7 space-y-9">
        {sched && sched.recent.length > 0 && (
          <Rail title="Nove epizode">{sched.recent.map((x) => <ScheduleCard key={`r${x.tvId}`} x={x} fresh />)}</Rail>
        )}
        {sched && sched.upcoming.length > 0 && (
          <Rail title="Uskoro izlazi">{sched.upcoming.map((x) => <ScheduleCard key={`u${x.tvId}`} x={x} />)}</Rail>
        )}
        {sections?.map((s) =>
          grid ? (
            <section key={s.title} className="mx-auto max-w-[1600px] px-4 md:px-10">
              <h2 className="mb-3 text-[22px] font-extrabold tracking-tight md:text-2xl">{s.title} <span className="text-muted">{s.items.length || ""}</span></h2>
              {s.items.length ? <PosterGrid items={s.items} /> : <p className="text-sm text-muted">{s.empty}</p>}
            </section>
          ) : s.items.length ? (
            <Rail key={s.title} title={s.title}>
              {s.items.map((it) => <PosterCard key={it.key} item={it} />)}
            </Rail>
          ) : (
            <section key={s.title} className="mx-auto max-w-[1600px] px-4 md:px-10">
              <h2 className="mb-2 text-[22px] font-extrabold tracking-tight md:text-2xl">{s.title}</h2>
              <p className="text-sm text-muted">{s.empty}</p>
            </section>
          ),
        )}
      </div>
      {sections && sections.every((s) => !s.items.length) && (
        <div className="mx-auto mt-8 max-w-[1600px] px-4 md:px-10">
          <Link href="/search/" className="inline-block rounded-full bg-fg px-6 py-3 font-bold text-bg">Otkrij drame</Link>
        </div>
      )}
    </div>
  );
}

const DAYS = ["Ned", "Pon", "Uto", "Sri", "Čet", "Pet", "Sub"];
function when(date: string) {
  const d = new Date(`${date}T12:00:00`);
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 864e5);
  if (diff === 0) return "Danas";
  if (diff === 1) return "Sutra";
  if (diff === -1) return "Jučer";
  return `${DAYS[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`;
}

function ScheduleCard({ x, fresh }: { x: ScheduleItem; fresh?: boolean }) {
  return (
    <Link href={x.href} className="group relative block w-[64vw] max-w-[300px] shrink-0 snap-start active:scale-[0.98] transition sm:w-72">
      <div className="shimmer relative aspect-video overflow-hidden rounded-[1.3rem] ring-1 ring-white/10">
        {(x.backdrop ?? x.poster) && <FadeImg src={x.backdrop ?? x.poster} alt="" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-transparent" />
        <span className={`absolute left-3 top-3 rounded-xl px-2.5 py-1 text-[12px] font-bold ${fresh ? "bg-accent" : "glass"}`}>
          {fresh ? `Novo · ${when(x.date)}` : when(x.date)}
        </span>
        <div className="absolute inset-x-3 bottom-2.5">
          <p className="text-[12px] font-extrabold text-fg/85">S{x.season} E{x.episode}</p>
          <p className="line-clamp-1 font-extrabold">{x.name}</p>
        </div>
      </div>
    </Link>
  );
}
