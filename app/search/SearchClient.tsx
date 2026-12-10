"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PersonCard, PosterCard, PosterGrid, type PersonItem, type PosterItem } from "@/components/cards";
import { Rail } from "@/components/Rail";
import { search } from "@/lib/addons/catalog";
import { discoverCDramas, hasTmdb, img, searchPeople, searchTv, TV_GENRES, type TvListItem } from "@/lib/tmdb";
import { metaToPoster, personHref, tvToPoster } from "@/lib/mappers";

type Result = { dramas: PosterItem[]; people: PersonItem[]; addons: { title: string; items: PosterItem[] }[] };

async function runSearch(q: string): Promise<Result> {
  const tmdb = hasTmdb();
  const [tv, people, addons] = await Promise.all([
    tmdb ? searchTv(q).catch(() => []) : [],
    tmdb ? searchPeople(q).catch(() => []) : [],
    // bez TMDB-a pretražujemo kroz addone (Cinemeta…)
    tmdb ? Promise.resolve([]) : search(q).catch(() => []),
  ]);
  return {
    dramas: tv.map((t) => tvToPoster(t)),
    people: people.slice(0, 20).map((p) => ({ href: personHref(p.id), name: p.name, photo: img(p.profile_path, "w185") })),
    addons: addons.map((g) => ({ title: g.title, items: g.items.map(metaToPoster) })),
  };
}

export function SearchClient() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [input, setInput] = useState(q);
  const [res, setRes] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!q) return setRes(null);
    setLoading(true);
    runSearch(q)
      .then(setRes)
      .catch(() => setRes({ dramas: [], people: [], addons: [] }))
      .finally(() => setLoading(false));
  }, [q]);

  // pretraga dok tipkaš
  const onChange = (v: string) => {
    setInput(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => router.replace(`/search/?q=${encodeURIComponent(v.trim())}`), 400);
  };

  const empty = res && !res.dramas.length && !res.people.length && !res.addons.length;

  return (
    <div className="space-y-8">
      <div className="mx-auto max-w-[1600px] px-4 md:px-10">
        <h1 className="mb-5 text-[2.6rem] font-black leading-none tracking-tight md:text-5xl">Pretraga</h1>
        <div className="relative">
          <svg viewBox="0 0 24 24" className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4-4" />
          </svg>
          <input
            value={input}
            type="search"
            enterKeyHint="search"
            onChange={(e) => onChange(e.target.value)}
            placeholder="Drame, glumci…"
            className="w-full rounded-2xl bg-[#1c1c20] py-4 pl-12 pr-4 text-lg outline-none ring-1 ring-white/5 transition placeholder:text-muted focus:ring-accent/60"
          />
        </div>
      </div>
      {!q && <Discover />}
      {loading && <p className="mx-auto max-w-[1600px] px-4 text-muted md:px-10">Tražim…</p>}
      {!loading && empty && <p className="mx-auto max-w-[1600px] px-4 text-muted md:px-10">Nema rezultata za „{q}”.</p>}
      {!loading && res && (
        <>
          {res.people.length > 0 && (
            <Rail title="Glumci">{res.people.map((p) => <PersonCard key={p.href} p={p} />)}</Rail>
          )}
          {res.dramas.length > 0 && (
            <section className="mx-auto max-w-[1600px] px-4 md:px-10">
              <h2 className="mb-4 text-lg font-bold md:text-2xl">Drame</h2>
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

function Discover() {
  const [cat, setCat] = useState("pop");
  const [genre, setGenre] = useState("");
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
          {Array.from({ length: 9 }, (_, i) => <div key={i} className="aspect-[2/3] animate-pulse rounded-2xl bg-surface" />)}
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
