"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useHideTabBar } from "@/lib/tabbar";
import { Rail } from "@/components/Rail";
import { FadeImg } from "@/components/FadeImg";
import { TrackSheet } from "@/components/TrackSheet";
import { dramaHref, titleHref, watchHref } from "@/lib/mappers";
import { getSchedule, type ScheduleItem } from "@/lib/notify";
import { library, markMdlSynced, mdlHref, onTrackChange, STATUSES, statusInfo, type LibEntry, type Status, type Track } from "@/lib/tracking";
import { useSettings } from "@/lib/settings";
import { selection, tap } from "@/lib/haptics";
import { useLongPress } from "@/lib/useLongPress";

type Sort = "recent" | "name" | "score" | "progress";
type Tab = "all" | Status;
const HREFS = { drama: dramaHref, title: titleHref, watch: watchHref };

const toTrack = (e: LibEntry): Track => ({
  ...(e.track ?? { key: e.key, title: e.title, poster: e.poster, year: e.year, updatedAt: 0 }),
  tmdbId: e.track?.tmdbId ?? (e.key.startsWith("tmdb:") ? Number(e.key.slice(5)) : undefined),
  metaId: e.track?.metaId ?? e.progress?.metaId,
  status: e.status,
});

export function MyListClient() {
  const [entries, setEntries] = useState<LibEntry[] | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [grid, setGrid] = useState(false);
  const [edit, setEdit] = useState<LibEntry | null>(null);
  const [mdlOpen, setMdlOpen] = useState(false);
  const [sched, setSched] = useState<{ upcoming: ScheduleItem[]; recent: ScheduleItem[] } | null>(null);
  const [settings] = useSettings();

  useEffect(() => { getSchedule().then(setSched).catch(() => setSched(null)); }, []);
  useEffect(() => {
    const load = () => setEntries(library(HREFS));
    load();
    setGrid(localStorage.getItem("lotus:libGrid") === "1");
    const s = localStorage.getItem("lotus:libSort") as Sort | null;
    if (s) setSort(s);
    const t = sessionStorage.getItem("lotus:libTab") as Tab | null;
    if (t) setTab(t);
    return onTrackChange(load);
  }, []);

  const sorted = useMemo(() => {
    const by: Record<Sort, (a: LibEntry, b: LibEntry) => number> = {
      recent: (a, b) => b.at - a.at,
      name: (a, b) => a.title.localeCompare(b.title, "hr"),
      score: (a, b) => (b.score ?? 0) - (a.score ?? 0) || b.at - a.at,
      progress: (a, b) => (b.total ? b.eps / b.total : 0) - (a.total ? a.eps / a.total : 0) || b.at - a.at,
    };
    return [...(entries ?? [])].sort(by[sort]);
  }, [entries, sort]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: sorted.length };
    for (const e of sorted) c[e.status] = (c[e.status] ?? 0) + 1;
    return c;
  }, [sorted]);
  const stats = useMemo(() => {
    const eps = sorted.reduce((n, e) => n + e.eps, 0);
    return { eps, hours: Math.round((eps * 45) / 60) };
  }, [sorted]);
  const pending = settings.mdlTrack ? sorted.filter((e) => e.mdlPending) : [];

  const go = (t: Tab) => { selection(); setTab(t); sessionStorage.setItem("lotus:libTab", t); };
  const setS = (s: Sort) => { setSort(s); localStorage.setItem("lotus:libSort", s); };
  const toggleGrid = () => setGrid((g) => { localStorage.setItem("lotus:libGrid", g ? "0" : "1"); return !g; });

  const shown = tab === "all" ? sorted : sorted.filter((e) => e.status === tab);

  const watching = sorted.filter((e) => e.status === "watching");
  const featured = watching.find((e) => e.playHref) ?? null;
  const SORTS: { id: Sort; label: string }[] = [
    { id: "recent", label: "Nedavno" },
    { id: "name", label: "Naziv" },
    { id: "score", label: "Ocjena" },
    { id: "progress", label: "Napredak" },
  ];

  return (
    <div>
      <div className="mx-auto max-w-[1600px] px-4 md:px-10">
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="text-[34px] font-black leading-none tracking-tight md:text-5xl">Biblioteka</h1>
            {sorted.length > 0 && (
              <p className="mt-2 text-[14px] font-semibold text-muted">
                {sorted.length} {plural(sorted.length, "serija", "serije", "serija")} · {stats.eps} {plural(stats.eps, "epizoda", "epizode", "epizoda")} · {stats.hours} h
              </p>
            )}
          </div>
          {sorted.length > 0 && (
            <>
              <label className="glass-lite relative flex h-9 items-center gap-1 rounded-full pl-3 pr-2.5 text-[13px] font-bold active:scale-95">
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-fg/70" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3" /></svg>
                {SORTS.find((x) => x.id === sort)?.label}
                <select aria-label="Poredaj" value={sort} onChange={(e) => { selection(); setS(e.target.value as Sort); }} className="absolute inset-0 opacity-0">
                  {SORTS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                </select>
              </label>
              <button onClick={() => { tap(); toggleGrid(); }} aria-label="Prikaz" className="glass-lite flex h-9 w-9 items-center justify-center rounded-full active:scale-90">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                  {grid ? <path d="M3 5h18v3H3zm0 5.5h18v3H3zM3 16h18v3H3z" /> : <path d="M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z" />}
                </svg>
              </button>
            </>
          )}
        </div>

        {pending.length > 0 && (
          <button onClick={() => { tap(); setMdlOpen(true); }} className="mt-4 flex w-full items-center gap-2.5 rounded-xl bg-[#1e5aa8]/15 px-3 py-2 text-left active:scale-[0.99]">
            <span className="rounded-md bg-[#1e5aa8] px-1.5 py-0.5 text-[10px] font-black text-white">MDL</span>
            <span className="flex-1 text-[14px] font-semibold text-fg/85">{pending.length} {plural(pending.length, "promjena", "promjene", "promjena")} za upisati na MyDramaList</span>
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-fg/50" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="m9 6 6 6-6 6" /></svg>
          </button>
        )}

        {tab === "all" && featured && <Featured e={featured} onEdit={() => setEdit(featured)} />}

        {sorted.length > 0 && (
          <div className="no-scrollbar -mx-4 mt-5 flex gap-1.5 overflow-x-auto px-4 md:-mx-10 md:px-10">
            {([{ id: "all", label: "Sve", color: "" }, ...STATUSES] as { id: Tab; label: string; color: string }[])
              .filter((s) => s.id === "all" || (counts[s.id] ?? 0) > 0 || tab === s.id)
              .map((s) => {
                const on = tab === s.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => go(s.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[14px] font-bold transition active:scale-95 ${on ? "bg-fg text-bg" : "bg-white/[.07] text-fg/80"}`}
                  >
                    {s.color && <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} />}
                    {s.label}
                    <span className={`tabular-nums ${on ? "text-bg/45" : "text-muted"}`}>{counts[s.id] ?? 0}</span>
                  </button>
                );
              })}
          </div>
        )}
      </div>

      <div className="mt-7 space-y-9">
        {entries && sorted.length === 0 && <EmptyLibrary />}

        {tab === "all" ? (
          <>
            {sched && sched.recent.length > 0 && (
              <Rail title="Nove epizode">{sched.recent.map((x) => <ScheduleCard key={`r${x.tvId}`} x={x} fresh />)}</Rail>
            )}
            {watching.filter((e) => e !== featured).length > 0 && (
              <Rail title={featured ? "Također gledam" : "Gledam"}>
                {watching.filter((e) => e !== featured).map((e) => <WatchingCard key={e.key} e={e} onEdit={() => setEdit(e)} />)}
              </Rail>
            )}
            {sched && sched.upcoming.length > 0 && (
              <Rail title="Uskoro izlazi">{sched.upcoming.map((x) => <ScheduleCard key={`u${x.tvId}`} x={x} />)}</Rail>
            )}
            {STATUSES.filter((s) => s.id !== "watching" && (counts[s.id] ?? 0) > 0).map((s) => (
              <Rail key={s.id} title={s.label}>
                {sorted.filter((e) => e.status === s.id).map((e) => <PosterTile key={e.key} e={e} onEdit={() => setEdit(e)} />)}
              </Rail>
            ))}
            {sorted.length > 0 && <p className="px-4 text-center text-[12px] font-semibold text-muted/70">Zadrži prst na seriji za status, ocjenu i epizode</p>}
          </>
        ) : shown.length === 0 ? (
          <p className="mx-auto max-w-[1600px] px-4 text-muted md:px-10">Ovdje još nema serija.</p>
        ) : grid ? (
          <div className="mx-auto grid max-w-[1600px] grid-cols-3 gap-x-3 gap-y-5 px-4 sm:grid-cols-4 md:grid-cols-6 md:px-10">
            {shown.map((e) => <PosterTile key={e.key} e={e} onEdit={() => setEdit(e)} wide />)}
          </div>
        ) : (
          <div className="mx-auto max-w-[1600px] px-4 md:px-10">
            <div className="divide-y divide-white/[.06] overflow-hidden rounded-[1.4rem] bg-[#131318] ring-1 ring-white/[.05] md:grid md:grid-cols-2 md:divide-y-0 md:bg-transparent md:ring-0 md:gap-2">
              {shown.map((e) => <Row key={e.key} e={e} onEdit={() => setEdit(e)} />)}
            </div>
          </div>
        )}
      </div>

      {edit && <TrackSheet track={toTrack(edit)} eps={edit.eps} onClose={() => setEdit(null)} />}
      {mdlOpen && <MdlSheet items={pending} onClose={() => setMdlOpen(false)} />}
    </div>
  );
}

function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}

function Progress({ e, thick }: { e: LibEntry; thick?: boolean }) {
  if (!e.total) return null;
  return (
    <div className={`${thick ? "h-1.5" : "h-1"} overflow-hidden rounded-full bg-white/15`}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, (e.eps / e.total) * 100)}%`, background: statusInfo(e.status)?.color }} />
    </div>
  );
}

function EditButton({ onClick, className = "" }: { onClick: () => void; className?: string }) {
  return (
    <button onClick={(ev) => { ev.preventDefault(); ev.stopPropagation(); tap(); onClick(); }} aria-label="Uredi" className={`flex h-9 w-9 items-center justify-center rounded-full text-fg/60 active:scale-90 ${className}`}>
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor"><circle cx="5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="19" cy="12" r="1.9" /></svg>
    </button>
  );
}

/** Velika kartica: serija koju trenutno gledaš */
function Featured({ e, onEdit }: { e: LibEntry; onEdit: () => void }) {
  const img = e.track?.backdrop ?? e.progress?.poster ?? e.poster;
  const { handlers, pressing } = useLongPress(onEdit);
  return (
    <div {...handlers} className={`relative mt-5 transition ${pressing ? "scale-[0.98]" : ""}`}>
      <Link href={e.playHref ?? e.href} onClick={() => tap("medium")} className="block">
        <div className="shimmer relative aspect-[16/11] overflow-hidden rounded-[1.7rem] ring-1 ring-white/10 sm:aspect-[21/9]">
          {img && <FadeImg src={img} alt="" className="h-full w-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 via-45% to-transparent" />
          <span className="glass-lite absolute left-3.5 top-3.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider">Nastavi gledati</span>
          <div className="absolute inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 sm:max-w-md">
            <p className="line-clamp-2 text-[24px] font-black leading-tight tracking-tight sm:text-3xl">{e.title}</p>
            <p className="mt-1 text-[14px] font-bold text-fg/70">
              {e.nextLabel ? `Dalje: ${e.nextLabel}` : "Nastavi"}{e.total ? ` · ${e.eps} od ${e.total}` : ""}
            </p>
            {e.total ? <div className="mt-3"><Progress e={e} thick /></div> : null}
            <span className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-fg text-[16px] font-extrabold text-bg sm:w-48">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>Pusti
            </span>
          </div>
        </div>
      </Link>
      <EditButton onClick={onEdit} className="glass-lite absolute right-3.5 top-3 !text-fg" />
    </div>
  );
}

/** Red u popisu: plakat, status, epizode, ocjena */
function Row({ e, onEdit }: { e: LibEntry; onEdit: () => void }) {
  const s = statusInfo(e.status)!;
  const { handlers } = useLongPress(onEdit);
  return (
    <div {...handlers} className="flex items-center gap-3 px-3 py-2.5 md:rounded-2xl md:bg-[#131318] md:ring-1 md:ring-white/[.05]">
      <Link href={e.href} className="shimmer h-[4.8rem] w-[3.2rem] shrink-0 overflow-hidden rounded-[0.65rem]">
        {e.poster && <FadeImg src={e.poster} alt="" loading="lazy" className="h-full w-full object-cover" />}
      </Link>
      <Link href={e.href} className="min-w-0 flex-1">
        <p className="line-clamp-1 text-[16px] font-bold">{e.title}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[13px] font-semibold text-muted">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} />
          {s.label}
          {(e.eps > 0 || e.total) && <span>· {e.eps}{e.total ? `/${e.total}` : ""} ep</span>}
          {e.score ? <span className="text-gold">· ★ {e.score}</span> : null}
        </p>
        {e.total ? <div className="mt-2 max-w-[220px]"><Progress e={e} /></div> : null}
      </Link>
      {e.playHref && (
        <Link href={e.playHref} onClick={() => tap("medium")} aria-label="Pusti" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 active:scale-90">
          <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
        </Link>
      )}
      <EditButton onClick={onEdit} />
    </div>
  );
}

/** Plakat sa statusom i napretkom (dugi pritisak: uredi) */
function PosterTile({ e, onEdit, wide }: { e: LibEntry; onEdit: () => void; wide?: boolean }) {
  const { handlers, pressing } = useLongPress(onEdit);
  return (
    <div {...handlers} className={`relative shrink-0 snap-start transition ${pressing ? "scale-[0.96]" : ""} ${wide ? "" : "w-[30vw] max-w-[180px] sm:w-36 md:w-44"}`}>
      <Link href={e.href} className="block">
        <div className="shimmer relative aspect-[2/3] overflow-hidden rounded-2xl ring-1 ring-white/[.06]">
          {e.poster ? <FadeImg src={e.poster} alt={e.title} loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-end p-3 text-sm font-bold">{e.title}</div>}
          {e.score ? <span className="glass-lite absolute left-1.5 top-1.5 rounded-lg px-1.5 py-0.5 text-[11px] font-extrabold text-gold">★ {e.score}</span> : null}
          {e.total && e.eps > 0 && e.eps < e.total ? <div className="absolute inset-x-2 bottom-2"><Progress e={e} /></div> : null}
        </div>
        <p className="mt-2 line-clamp-1 text-[14px] font-bold">{e.title}</p>
        <p className="line-clamp-1 text-[12px] font-semibold text-muted">
          {e.eps > 0 || e.total ? `${e.eps}${e.total ? `/${e.total}` : ""} ep` : e.year ?? ""}
        </p>
      </Link>
    </div>
  );
}

/** "Gledam": široka kartica s nastavkom (dugi pritisak: uredi) */
function WatchingCard({ e, onEdit }: { e: LibEntry; onEdit: () => void }) {
  const img = e.track?.backdrop ?? e.progress?.poster ?? e.poster;
  const { handlers, pressing } = useLongPress(onEdit);
  return (
    <div {...handlers} className={`relative w-[72vw] max-w-[340px] shrink-0 snap-start transition sm:w-80 ${pressing ? "scale-[0.97]" : ""}`}>
      <Link href={e.playHref ?? e.href} onClick={() => tap("medium")} className="block">
        <div className="shimmer relative aspect-video overflow-hidden rounded-[1.3rem] ring-1 ring-white/10">
          {img && <FadeImg src={img} alt="" loading="lazy" className="h-full w-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-transparent" />
          <span className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-black">
            <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          </span>
          <div className="absolute inset-x-3.5 bottom-3">
            <p className="line-clamp-1 text-[17px] font-extrabold">{e.title}</p>
            <p className="text-[12px] font-bold text-fg/70">{e.nextLabel ? `Dalje: ${e.nextLabel}` : "Nastavi"}{e.total ? ` · ${e.eps}/${e.total}` : ""}</p>
            <div className="mt-2"><Progress e={e} /></div>
          </div>
        </div>
      </Link>
    </div>
  );
}

function EmptyLibrary() {
  return (
    <div className="mx-auto max-w-md px-6 py-10 text-center">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-accent to-[#7c3aed] text-4xl shadow-xl shadow-accent/20"><svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5V5a2 2 0 0 1 2-2h12v14H6a2 2 0 0 0-2 2.5Zm0 0A2 2 0 0 0 6 22h12v-5" /></svg></div>
      <p className="mt-5 text-xl font-extrabold">Biblioteka je prazna</p>
      <p className="mt-2 text-muted">Serije koje gledaš pojave se ovdje same. Na stranici serije dodirni „Dodaj u listu” za status i ocjenu, kao na MyDramaList.</p>
      <Link href="/search/" className="mt-6 inline-block rounded-full bg-fg px-6 py-3 font-bold text-bg">Otkrij drame</Link>
    </div>
  );
}

/** Popis promjena za upisati na MyDramaList */
function MdlSheet({ items, onClose }: { items: LibEntry[]; onClose: () => void }) {
  useHideTabBar();
  const [done, setDone] = useState<Set<string>>(new Set());
  const mark = (e: LibEntry) => { tap(); markMdlSynced(e); setDone((d) => new Set(d).add(e.key)); };
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div className="max-h-[85svh] w-full max-w-lg overflow-y-auto rounded-t-[1.8rem] bg-[#17171c] px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-3 ring-1 ring-white/10 sm:rounded-[1.8rem]" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/20" />
        <div className="flex items-center gap-2 px-1">
          <span className="rounded-md bg-[#1e5aa8] px-1.5 py-0.5 text-[11px] font-black text-white">MDL</span>
          <h2 className="flex-1 text-xl font-black">Za MyDramaList</h2>
        </div>
        <p className="mt-1 px-1 text-[13px] text-muted">Otvori seriju na MDL-u, upiši status i epizode („Add to List”), pa označi ✓.</p>
        <div className="mt-4 space-y-2">
          {items.map((e) => {
            const s = statusInfo(e.status)!;
            const ok = done.has(e.key);
            return (
              <div key={e.key} className={`flex items-center gap-3 rounded-2xl bg-white/[.05] p-2.5 transition ${ok ? "opacity-40" : ""}`}>
                <div className="h-16 w-11 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                  {e.poster && <FadeImg src={e.poster} alt="" className="h-full w-full object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 font-bold">{e.title}</p>
                  <p className="text-[13px] text-muted">
                    {s.mdl} · {e.eps}{e.total ? `/${e.total}` : ""} ep{e.score ? ` · ★ ${e.score}` : ""}
                  </p>
                </div>
                <a href={mdlHref(e.track ?? { title: e.title })} target="_blank" rel="noreferrer" className="rounded-full bg-[#1e5aa8] px-3.5 py-2 text-[13px] font-bold text-white active:scale-95">Otvori ↗</a>
                <button onClick={() => mark(e)} disabled={ok} aria-label="Upisano" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 font-black active:scale-90">✓</button>
              </div>
            );
          })}
        </div>
        <button
          onClick={() => { items.forEach((e) => !done.has(e.key) && markMdlSynced(e)); onClose(); }}
          className="mt-5 w-full rounded-2xl bg-white/10 py-3 font-bold active:scale-[0.98]"
        >
          Označi sve kao upisano
        </button>
      </div>
    </div>,
    document.body,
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
        {(x.backdrop ?? x.poster) && <FadeImg src={x.backdrop ?? x.poster} alt="" loading="lazy" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-transparent" />
        <span className={`absolute left-3 top-3 rounded-xl px-2.5 py-1 text-[12px] font-bold ${fresh ? "bg-accent" : "glass-lite"}`}>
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
