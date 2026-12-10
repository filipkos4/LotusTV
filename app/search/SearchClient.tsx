"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PersonCard, PosterCard, PosterGrid, type PersonItem, type PosterItem } from "@/components/cards";
import { FadeImg } from "@/components/FadeImg";
import { Rail } from "@/components/Rail";
import { search } from "@/lib/addons/catalog";
import { discoverCDramas, hasTmdb, img, searchPeople, searchTv, TV_GENRES, type TvListItem } from "@/lib/tmdb";
import { dramaHref, metaToPoster, personHref, tvToPoster } from "@/lib/mappers";
import { selection, tap } from "@/lib/haptics";

type Result = { top?: TvListItem; dramas: PosterItem[]; people: PersonItem[]; addons: { title: string; items: PosterItem[] }[] };

async function runSearch(q: string): Promise<Result> {
  const tmdb = hasTmdb();
  const [tv, people, addons] = await Promise.all([
    tmdb ? searchTv(q).catch(() => []) : [],
    tmdb ? searchPeople(q).catch(() => []) : [],
    // bez TMDB-a pretražujemo kroz addone (Cinemeta…)
    tmdb ? Promise.resolve([]) : search(q).catch(() => []),
  ]);
  const top = tv.find((t) => t.backdrop_path || t.poster_path);
  return {
    top,
    dramas: tv.filter((t) => t !== top).map((t) => tvToPoster(t)),
    people: people.slice(0, 20).map((p) => ({ href: personHref(p.id), name: p.name, photo: img(p.profile_path, "w185") })),
    addons: addons.map((g) => ({ title: g.title, items: g.items.map(metaToPoster) })),
  };
}

// ---------- nedavne pretrage ----------
const RECENT = "lotus:recentSearch";
const getRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT) ?? "[]"); } catch { return []; } };
function addRecent(q: string) {
  const v = q.trim();
  if (v.length < 2) return;
  localStorage.setItem(RECENT, JSON.stringify([v, ...getRecent().filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, 8)));
}

// ---------- prijedlozi dok tipkaš ----------
type Suggest = { tv: TvListItem[]; people: { id: number; name: string; profile_path?: string | null }[] };

function useSuggestions(text: string) {
  const [s, setS] = useState<Suggest | null>(null);
  useEffect(() => {
    const q = text.trim();
    if (!q || !hasTmdb()) return setS(null);
    let alive = true;
    const t = setTimeout(() => {
      Promise.all([searchTv(q).catch(() => []), q.length >= 3 ? searchPeople(q).catch(() => []) : []]).then(([tv, people]) => {
        if (alive) setS({ tv: tv.slice(0, 6), people: people.slice(0, 3) });
      });
    }, 180);
    return () => { alive = false; clearTimeout(t); };
  }, [text]);
  return s;
}

function Highlight({ text, q }: { text: string; q: string }) {
  const i = text.toLowerCase().indexOf(q.trim().toLowerCase());
  if (!q.trim() || i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<span className="text-accent-soft">{text.slice(i, i + q.trim().length)}</span>{text.slice(i + q.trim().length)}</>;
}

export function SearchClient() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const g = params.get("g") ?? "";
  const [input, setInput] = useState(q);
  const [focus, setFocus] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const sugg = useSuggestions(focus && input.trim() !== q ? input : "");

  useEffect(() => setRecent(getRecent()), []);
  useEffect(() => setInput(q), [q]);

  useEffect(() => {
    if (!q) return setRes(null);
    setLoading(true);
    runSearch(q)
      .then(setRes)
      .catch(() => setRes({ dramas: [], people: [], addons: [] }))
      .finally(() => setLoading(false));
  }, [q]);

  const commit = (v: string) => {
    const t = v.trim();
    setInput(t);
    inputRef.current?.blur();
    setFocus(false);
    if (t) { addRecent(t); setRecent(getRecent()); }
    router.replace(t ? `/search/?q=${encodeURIComponent(t)}` : "/search/");
  };
  const open = (href: string) => { addRecent(input); tap(); router.push(href); };

  const empty = res && !res.top && !res.dramas.length && !res.people.length && !res.addons.length;
  const showSugg = focus && input.trim() && input.trim() !== q;

  return (
    <div className="space-y-8">
      <div className="mx-auto max-w-[1600px] px-4 md:px-10">
        <h1 className="mb-5 text-[2.6rem] font-black leading-none tracking-tight md:text-5xl">Pretraga</h1>
        <form
          className="relative flex items-center gap-3"
          onSubmit={(e) => { e.preventDefault(); commit(input); }}
          role="search"
        >
          <div className="relative flex-1">
            <svg viewBox="0 0 24 24" className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4-4" />
            </svg>
            <input
              ref={inputRef}
              value={input}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              onFocus={() => setFocus(true)}
              onBlur={() => setTimeout(() => setFocus(false), 150)}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Drame, glumci…"
              className="w-full rounded-2xl bg-[#1c1c20] py-4 pl-12 pr-11 text-lg outline-none ring-1 ring-white/5 transition placeholder:text-muted focus:ring-accent/60 [&::-webkit-search-cancel-button]:hidden"
            />
            {input && (
              <button type="button" aria-label="Obriši" onMouseDown={(e) => e.preventDefault()} onClick={() => { setInput(""); inputRef.current?.focus(); }}
                className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white/25 text-xs font-black text-bg">✕</button>
            )}
          </div>
          {(focus || q) && (
            <button type="button" onClick={() => commit("")} className="shrink-0 text-[16px] font-semibold text-accent-soft">Odustani</button>
          )}

          {/* prijedlozi */}
          {showSugg && sugg && (sugg.tv.length > 0 || sugg.people.length > 0) && (
            <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl bg-[#1c1c20]/[.98] shadow-2xl shadow-black/60 ring-1 ring-white/10" onMouseDown={(e) => e.preventDefault()}>
              {sugg.tv.map((t) => (
                <button key={t.id} type="button" onClick={() => open(dramaHref(t.id))} className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-white/5">
                  <span className="h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                    {t.poster_path && <FadeImg src={img(t.poster_path, "w92")} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-bold"><Highlight text={t.name} q={input} /></span>
                    <span className="block truncate text-[13px] text-muted">
                      {[t.original_name !== t.name ? t.original_name : null, t.first_air_date?.slice(0, 4), t.vote_count && t.vote_count >= 5 ? `★ ${(t.vote_average ?? 0).toFixed(1)}` : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="text-muted">›</span>
                </button>
              ))}
              {sugg.people.map((p) => (
                <button key={p.id} type="button" onClick={() => open(personHref(p.id))} className="flex w-full items-center gap-3 border-t border-white/5 px-3 py-2.5 text-left active:bg-white/5">
                  <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-surface-2">
                    {p.profile_path && <FadeImg src={img(p.profile_path, "w92")} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-bold"><Highlight text={p.name} q={input} /></span>
                    <span className="block text-[13px] text-muted">Glumac</span>
                  </span>
                  <span className="text-muted">›</span>
                </button>
              ))}
              <button type="submit" className="flex w-full items-center gap-2 border-t border-white/5 px-4 py-3.5 text-left text-[15px] font-bold text-accent-soft active:bg-white/5">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4-4" /></svg>
                Svi rezultati za „{input.trim()}”
              </button>
            </div>
          )}
        </form>

        {/* nedavne pretrage */}
        {!q && recent.length > 0 && (
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[13px] font-bold uppercase tracking-widest text-muted">Nedavno</h2>
              <button onClick={() => { localStorage.removeItem(RECENT); setRecent([]); }} className="text-[13px] font-semibold text-accent-soft">Obriši</button>
            </div>
            <div className="flex flex-wrap gap-2">
              {recent.map((r) => (
                <button key={r} onClick={() => commit(r)} className="flex items-center gap-1.5 rounded-full bg-[#1c1c20] px-3.5 py-2 text-[14px] font-semibold ring-1 ring-white/5 active:scale-95">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-muted" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M12 7v5l3 2M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" /></svg>
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {!q && <GenreTiles active={g} />}
      {!q && <Discover key={g} initialGenre={g} />}

      {loading && (
        <div className="mx-auto grid max-w-[1600px] grid-cols-3 gap-3 px-4 sm:grid-cols-4 md:grid-cols-6 md:px-10">
          {Array.from({ length: 9 }, (_, i) => <div key={i} className="shimmer aspect-[2/3] rounded-2xl" />)}
        </div>
      )}
      {!loading && empty && (
        <div className="mx-auto max-w-[1600px] px-4 py-10 text-center md:px-10">
          <p className="text-5xl">🔍</p>
          <p className="mt-3 text-lg font-bold">Nema rezultata za „{q}”</p>
          <p className="mt-1 text-muted">Probaj engleski ili kineski naziv, ili ime glumca.</p>
        </div>
      )}
      {!loading && res && (
        <>
          {res.top && <TopResult t={res.top} />}
          {res.people.length > 0 && (
            <Rail title="Glumci">{res.people.map((p) => <PersonCard key={p.href} p={p} />)}</Rail>
          )}
          {res.dramas.length > 0 && (
            <section className="mx-auto max-w-[1600px] px-4 md:px-10">
              <h2 className="mb-4 text-[22px] font-extrabold tracking-tight md:text-2xl">Drame</h2>
              <PosterGrid items={res.dramas} />
            </section>
          )}
          {res.addons.map((g) => (
            <Rail key={g.title} title={g.title}>{g.items.map((m) => <PosterCard key={m.href} item={m} />)}</Rail>
          ))}
        </>
      )}
    </div>
  );
}

/** Najbolji rezultat: velika kartica sa slikom */
function TopResult({ t }: { t: TvListItem }) {
  const bg = img(t.backdrop_path ?? t.poster_path, "w780");
  return (
    <section className="mx-auto max-w-[1600px] px-4 md:px-10">
      <h2 className="mb-3 text-[22px] font-extrabold tracking-tight">Najbolji rezultat</h2>
      <Link href={dramaHref(t.id)} onClick={() => tap()} className="group relative block aspect-[16/9] overflow-hidden rounded-[1.4rem] bg-surface-2 ring-1 ring-white/10 active:scale-[0.99] transition md:max-w-xl">
        {bg && <FadeImg src={bg} alt="" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-transparent" />
        <div className="absolute inset-x-4 bottom-4">
          <p className="text-[22px] font-black leading-tight">{t.name}</p>
          <p className="mt-0.5 text-[14px] font-semibold text-fg/70">
            {[t.original_name !== t.name ? t.original_name : null, t.first_air_date?.slice(0, 4), t.genre_ids?.[0] ? TV_GENRES[t.genre_ids[0]] : null].filter(Boolean).join(" · ")}
            {t.vote_count && t.vote_count >= 5 ? <span className="ml-2 text-gold">★ {(t.vote_average ?? 0).toFixed(1)}</span> : null}
          </p>
        </div>
      </Link>
    </section>
  );
}

/** Žanrovi kao šarene pločice */
const TILES: { id: number; label: string; from: string; to: string; icon: string }[] = [
  { id: 10765, label: "Fantastika", from: "#7c3aed", to: "#1e1b4b", icon: "🐉" },
  { id: 10759, label: "Akcija i wuxia", from: "#dc2626", to: "#450a0a", icon: "⚔️" },
  { id: 18, label: "Drama", from: "#db2777", to: "#4a044e", icon: "🎭" },
  { id: 35, label: "Komedija", from: "#f59e0b", to: "#78350f", icon: "😄" },
  { id: 9648, label: "Misterij", from: "#0891b2", to: "#082f49", icon: "🕵️" },
  { id: 80, label: "Krimi", from: "#475569", to: "#0f172a", icon: "🔎" },
  { id: 10768, label: "Povijest i politika", from: "#b45309", to: "#292524", icon: "🏯" },
  { id: 10766, label: "Sapunica", from: "#e11d48", to: "#3f0d1d", icon: "💕" },
];

function GenreTiles({ active }: { active: string }) {
  const router = useRouter();
  if (typeof window !== "undefined" && !hasTmdb()) return null;
  return (
    <section className="mx-auto max-w-[1600px] px-4 md:px-10">
      <h2 className="mb-3 text-[22px] font-extrabold tracking-tight">Žanrovi</h2>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {TILES.map((t) => {
          const on = active === String(t.id);
          return (
            <button
              key={t.id}
              onClick={() => { selection(); router.replace(on ? "/search/" : `/search/?g=${t.id}`, { scroll: false }); }}
              className={`relative h-[4.6rem] overflow-hidden rounded-2xl px-4 text-left text-[16px] font-extrabold transition active:scale-95 ${on ? "ring-2 ring-white" : "ring-1 ring-white/10"}`}
              style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }}
            >
              <span className="relative z-10">{t.label}</span>
              <span className="absolute -bottom-2 -right-1 rotate-12 text-[2.6rem] opacity-80">{t.icon}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ---------- Otkrij: katalog + žanr + godina ----------
const CATALOGS: { id: string; label: string; params: () => Record<string, string | number> }[] = [
  { id: "pop", label: "Popularno", params: () => ({}) },
  { id: "new", label: "Najnovije", params: () => ({ sort_by: "first_air_date.desc", "first_air_date.lte": new Date().toISOString().slice(0, 10), "vote_count.gte": 2 }) },
  { id: "top", label: "Najbolje ocijenjene", params: () => ({ sort_by: "vote_average.desc", "vote_count.gte": 50 }) },
  { id: "votes", label: "Najviše glasova", params: () => ({ sort_by: "vote_count.desc" }) },
];
const GENRES = [10765, 10759, 18, 35, 9648, 80, 10768, 10766, 10751];
const YEARS = Array.from({ length: 12 }, (_, i) => new Date().getFullYear() - i);

function Pill({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="relative shrink-0">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-2xl bg-[#1c1c20] py-3 pl-4 pr-10 text-[15px] font-bold outline-none ring-1 ring-white/5"
      >
        {children}
      </select>
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
    </label>
  );
}

function Discover({ initialGenre = "" }: { initialGenre?: string }) {
  const [cat, setCat] = useState("pop");
  const [genre, setGenre] = useState(initialGenre);
  const [year, setYear] = useState("");
  const [items, setItems] = useState<TvListItem[] | null>(null);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(true);
  const tmdb = typeof window !== "undefined" && hasTmdb();

  useEffect(() => {
    if (!hasTmdb()) return;
    let alive = true;
    const c = CATALOGS.find((x) => x.id === cat)!;
    const params = { ...c.params(), page, ...(genre ? { with_genres: genre } : {}), ...(year ? { first_air_date_year: year } : {}) };
    discoverCDramas(params)
      .then((r) => {
        if (!alive) return;
        setMore(r.length >= 20);
        setItems((prev) => {
          const base = page === 1 ? [] : prev ?? [];
          const seen = new Set(base.map((x) => x.id));
          return [...base, ...r.filter((x) => !seen.has(x.id))];
        });
      })
      .catch(() => alive && setItems((p) => p ?? []));
    return () => { alive = false; };
  }, [cat, genre, year, page]);

  const reset = (f: () => void) => { f(); setPage(1); setItems(null); };
  if (!tmdb) return null;

  return (
    <section className="mx-auto max-w-[1600px] px-4 md:px-10">
      <h2 className="text-[2.3rem] font-black leading-none tracking-tight md:text-4xl">Otkrij</h2>
      <div className="no-scrollbar -mx-4 mt-4 flex gap-2.5 overflow-x-auto px-4">
        <Pill value={cat} onChange={(v) => reset(() => setCat(v))}>
          {CATALOGS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Pill>
        <Pill value={genre} onChange={(v) => reset(() => setGenre(v))}>
          <option value="">Svi žanrovi</option>
          {GENRES.map((g) => <option key={g} value={g}>{TV_GENRES[g]}</option>)}
        </Pill>
        <Pill value={year} onChange={(v) => reset(() => setYear(v))}>
          <option value="">Sve godine</option>
          {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
        </Pill>
      </div>
      <p className="mb-4 mt-3 text-[15px] font-semibold text-muted">
        Kineske drame • {CATALOGS.find((c) => c.id === cat)!.label}{genre ? ` • ${TV_GENRES[Number(genre)]}` : ""}{year ? ` • ${year}` : ""}
      </p>
      {items === null ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {Array.from({ length: 9 }, (_, i) => <div key={i} className="shimmer aspect-[2/3] rounded-2xl" />)}
        </div>
      ) : items.length === 0 ? (
        <p className="text-muted">Nema rezultata za ovaj odabir.</p>
      ) : (
        <>
          <PosterGrid items={items.map((t) => ({ ...tvToPoster(t), sub: undefined, rating: undefined }))} />
          {more && (
            <button onClick={() => setPage((p) => p + 1)} className="mx-auto mt-6 block rounded-full bg-[#1c1c20] px-8 py-3 font-bold ring-1 ring-white/10 active:scale-95">
              Učitaj još
            </button>
          )}
        </>
      )}
    </section>
  );
}
