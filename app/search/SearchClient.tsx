"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { forwardRef, useEffect, useRef, useState } from "react";
import { PersonCard, PosterCard, PosterGrid } from "@/components/cards";
import { FadeImg } from "@/components/FadeImg";
import { Rail } from "@/components/Rail";
import { hasTmdb, img, TV_GENRES, type TvListItem } from "@/lib/tmdb";
import { dramaHref, personHref, tvToPoster } from "@/lib/mappers";
import { addRecent, CATALOGS, clearRecent, discoverPage, GENRES, genreArt, getRecent, isEmptyResult, loadSuggest, runSearch, TILES, YEARS, type SearchResult, type Suggest } from "@/lib/searchData";
import { useNativeSearch } from "@/lib/nativeSearch";
import { selection, tap } from "@/lib/haptics";

function useSuggestions(text: string) {
  const [s, setS] = useState<Suggest | null>(null);
  useEffect(() => {
    const q = text.trim();
    if (!q || !hasTmdb()) return setS(null);
    let alive = true;
    const t = setTimeout(() => loadSuggest(q).then((r) => alive && setS(r)), 180);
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
  const native = useNativeSearch();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  // iOS aplikacija: pretragu crta nativni ekran (web dio se tada ni ne pokreće)
  return !ready || native ? <div className="min-h-svh" /> : <WebSearch />;
}

function WebSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const g = params.get("g") ?? "";
  const [input, setInput] = useState(q);
  const [focus, setFocus] = useState(false);
  const [res, setRes] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const discoverRef = useRef<HTMLElement>(null);
  const sugg = useSuggestions(focus && input.trim() !== q ? input : "");

  const [stuck, setStuck] = useState(false);
  useEffect(() => setRecent(getRecent()), []);
  useEffect(() => {
    const on = () => setStuck(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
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

  const empty = res && isEmptyResult(res);
  const showSugg = focus && input.trim() && input.trim() !== q;

  return (
    <div>
      <h1 className="mx-auto max-w-[1600px] px-4 text-[34px] font-black leading-none tracking-tight md:px-10 md:text-5xl">Pretraga</h1>
      <div
        className={`sticky top-0 z-30 mt-[calc(0.5rem-env(safe-area-inset-top))] pb-3 pt-[calc(env(safe-area-inset-top)+0.5rem)] transition-colors duration-200 ${stuck ? "bg-bg/95 shadow-[0_1px_0_rgba(255,255,255,.06)] backdrop-blur-2xl" : ""}`}
      >
        <form
          className="relative mx-auto flex max-w-[1600px] items-center gap-3 px-4 md:px-10"
          onSubmit={(e) => { e.preventDefault(); commit(input); }}
          role="search"
        >
          <div className="relative flex-1">
            <svg viewBox="0 0 24 24" className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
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
              placeholder="Drame, glumci, kineski naziv…"
              className="h-11 w-full rounded-xl bg-white/[.09] pl-10 pr-10 text-[17px] outline-none transition placeholder:text-muted focus:bg-white/[.12] [&::-webkit-search-cancel-button]:hidden"
            />
            {input && (
              <button type="button" aria-label="Obriši" onMouseDown={(e) => e.preventDefault()} onClick={() => { setInput(""); inputRef.current?.focus(); }}
                className="absolute right-3 top-1/2 flex h-[18px] w-[18px] -translate-y-1/2 items-center justify-center rounded-full bg-white/40 text-bg">
                <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            )}
          </div>
          {(focus || q) && (
            <button type="button" onClick={() => commit("")} className="shrink-0 text-[17px] font-medium text-accent-soft active:opacity-60">Odustani</button>
          )}

          {/* prijedlozi */}
          {showSugg && sugg && (sugg.tv.length > 0 || sugg.people.length > 0) && (
            <div className="absolute inset-x-4 top-full z-30 mt-2 overflow-hidden rounded-2xl bg-[#1c1c22] md:inset-x-10 shadow-2xl shadow-black/60 ring-1 ring-white/10 backdrop-blur-2xl" onMouseDown={(e) => e.preventDefault()}>
              {sugg.tv.map((t) => (
                <button key={t.id} type="button" onClick={() => open(dramaHref(t.id))} className="flex w-full items-center gap-3 px-3 py-2 text-left active:bg-white/5">
                  <span className="h-[3.4rem] w-[2.3rem] shrink-0 overflow-hidden rounded-md bg-surface-2">
                    {t.poster_path && <FadeImg src={img(t.poster_path, "w92")} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold"><Highlight text={t.name} q={input} /></span>
                    <span className="block truncate text-[13px] text-muted">
                      {["Drama", t.first_air_date?.slice(0, 4), t.original_name !== t.name ? t.original_name : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {t.vote_count && t.vote_count >= 5 ? <span className="text-[13px] font-bold text-gold">★ {(t.vote_average ?? 0).toFixed(1)}</span> : null}
                </button>
              ))}
              {sugg.people.map((p) => (
                <button key={p.id} type="button" onClick={() => open(personHref(p.id))} className="flex w-full items-center gap-3 px-3 py-2 text-left active:bg-white/5">
                  <span className="h-[2.3rem] w-[2.3rem] shrink-0 overflow-hidden rounded-full bg-surface-2">
                    {p.profile_path && <FadeImg src={img(p.profile_path, "w92")} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold"><Highlight text={p.name} q={input} /></span>
                    <span className="block text-[13px] text-muted">Glumac</span>
                  </span>
                </button>
              ))}
              <button type="submit" className="flex w-full items-center gap-2.5 border-t border-white/[.07] px-3.5 py-3 text-left text-[15px] font-semibold text-accent-soft active:bg-white/5">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4-4" /></svg>
                Svi rezultati za „{input.trim()}”
              </button>
            </div>
          )}
        </form>
      </div>

      <div className="mx-auto max-w-[1600px] px-4 md:px-10">
        {/* nedavne pretrage */}
        {!q && recent.length > 0 && (
          <div className="mt-2">
            <div className="flex items-baseline justify-between">
              <h2 className="text-[20px] font-black tracking-tight">Nedavno</h2>
              <button onClick={() => { tap(); clearRecent(); setRecent([]); }} className="text-[15px] font-medium text-accent-soft active:opacity-60">Obriši</button>
            </div>
            <div className="mt-1 divide-y divide-white/[.07]">
              {recent.slice(0, 4).map((r) => (
                <div key={r} className="flex items-center">
                  <button onClick={() => commit(r)} className="flex flex-1 items-center gap-3 py-3 text-left text-[16px] active:opacity-60">
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-muted" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4-4" /></svg>
                    <span className="truncate">{r}</span>
                  </button>
                  <button aria-label="Upiši" onClick={() => { setInput(r); inputRef.current?.focus(); }} className="p-2 text-muted active:opacity-60">
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M17 17 7 7m0 0v8m0-8h8" /></svg>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="mt-7 space-y-9">
      {!q && <GenreTiles active={g} onPick={() => setTimeout(() => discoverRef.current?.scrollIntoView({ behavior: "smooth" }), 60)} />}
      {!q && <Discover ref={discoverRef} key={g} initialGenre={g} />}

      {loading && (
        <div className="mx-auto grid max-w-[1600px] grid-cols-3 gap-3 px-4 sm:grid-cols-4 md:grid-cols-6 md:px-10">
          {Array.from({ length: 9 }, (_, i) => <div key={i} className="shimmer aspect-[2/3] rounded-2xl" />)}
        </div>
      )}
      {!loading && empty && (
        <div className="mx-auto max-w-[1600px] px-4 py-10 text-center md:px-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/[.07]"><svg viewBox="0 0 24 24" className="h-7 w-7 text-muted" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4-4" /></svg></div>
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
              <h2 className="mb-3 text-[22px] font-black tracking-tight">Drame</h2>
              <PosterGrid items={res.dramas} />
            </section>
          )}
          {res.addons.map((g) => (
            <Rail key={g.title} title={g.title}>{g.items.map((m) => <PosterCard key={m.href} item={m} />)}</Rail>
          ))}
        </>
      )}
      </div>
    </div>
  );
}

/** Najbolji rezultat: velika kartica sa slikom */
function TopResult({ t }: { t: TvListItem }) {
  const bg = img(t.backdrop_path ?? t.poster_path, "w780");
  return (
    <section className="mx-auto max-w-[1600px] px-4 md:px-10">
      <h2 className="mb-3 text-[22px] font-black tracking-tight">Najbolji rezultat</h2>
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

function useGenreArt() {
  const [art, setArt] = useState<Record<number, string>>({});
  useEffect(() => {
    if (!hasTmdb()) return;
    let alive = true;
    void genreArt().then((a) => alive && setArt(a));
    return () => { alive = false; };
  }, []);
  return art;
}

function GenreTiles({ active, onPick }: { active: string; onPick: () => void }) {
  const router = useRouter();
  const art = useGenreArt();
  if (typeof window !== "undefined" && !hasTmdb()) return null;
  return (
    <section className="mx-auto max-w-[1600px] px-4 md:px-10">
      <h2 className="mb-3 text-[22px] font-black tracking-tight">Žanrovi</h2>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:gap-3.5">
        {TILES.map((t) => {
          const on = active === String(t.id);
          return (
            <button
              key={t.id}
              onClick={() => { selection(); router.replace(on ? "/search/" : `/search/?g=${t.id}`, { scroll: false }); if (!on) onPick(); }}
              className={`relative aspect-[16/10] overflow-hidden rounded-[1.1rem] text-left transition active:scale-[0.97] ${on ? "ring-[2.5px] ring-white" : "ring-1 ring-white/10"}`}
              style={{ background: `rgb(${t.color})` }}
            >
              {art[t.id] && <FadeImg src={art[t.id]} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              <span className="absolute inset-0" style={{ background: `linear-gradient(200deg, rgb(${t.color} / .15), rgb(${t.color} / .55) 45%, rgb(0 0 0 / .85))` }} />
              <span className="absolute inset-x-3 bottom-2.5 text-[17px] font-extrabold leading-tight drop-shadow md:text-[19px]">{t.label}</span>
              {on && (
                <span className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-black">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Mali padajući izbornik u obliku pilule */
function Pill({ value, label, onChange, children }: { value: string; label: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className={`relative flex shrink-0 items-center gap-1 rounded-full py-1.5 pl-3.5 pr-2.5 text-[14px] font-bold transition active:scale-95 ${value ? "bg-accent/20 text-accent-soft" : "bg-white/[.07] text-fg/80"}`}>
      {label}
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 opacity-70" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
      <select value={value} onChange={(e) => { selection(); onChange(e.target.value); }} className="absolute inset-0 opacity-0">
        {children}
      </select>
    </label>
  );
}

const Discover = forwardRef<HTMLElement, { initialGenre?: string }>(function Discover({ initialGenre = "" }, ref) {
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
    discoverPage(cat, genre, year, page, page === 1 ? [] : items ?? [])
      .then((r) => { if (alive) { setMore(r.more); setItems(r.items); } })
      .catch(() => alive && setItems((p) => p ?? []));
    return () => { alive = false; };
    // items: samo kao polazište za sljedeću stranicu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat, genre, year, page]);

  const reset = (f: () => void) => { f(); setPage(1); setItems(null); };
  if (!tmdb) return null;

  return (
    <section ref={ref} className="mx-auto max-w-[1600px] scroll-mt-[calc(env(safe-area-inset-top)+4.5rem)] px-4 md:px-10">
      <h2 className="text-[22px] font-black tracking-tight">Otkrij kineske drame</h2>
      <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-1.5 overflow-x-auto px-4 md:-mx-10 md:px-10">
        {CATALOGS.map((c) => (
          <button
            key={c.id}
            onClick={() => { selection(); reset(() => setCat(c.id)); }}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[14px] font-bold transition active:scale-95 ${cat === c.id ? "bg-fg text-bg" : "bg-white/[.07] text-fg/80"}`}
          >
            {c.label}
          </button>
        ))}
        <span className="mx-1 h-5 w-px shrink-0 bg-white/15" />
        <Pill value={genre} label={genre ? TV_GENRES[Number(genre)] : "Žanr"} onChange={(v) => reset(() => setGenre(v))}>
          <option value="">Svi žanrovi</option>
          {GENRES.map((g) => <option key={g} value={g}>{TV_GENRES[g]}</option>)}
        </Pill>
        <Pill value={year} label={year || "Godina"} onChange={(v) => reset(() => setYear(v))}>
          <option value="">Sve godine</option>
          {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
        </Pill>
      </div>
      <div className="mt-4">
        {items === null ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {Array.from({ length: 9 }, (_, i) => <div key={i} className="shimmer aspect-[2/3] rounded-2xl" />)}
          </div>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-muted">Nema drama za ovaj odabir.</p>
        ) : (
          <>
            <PosterGrid items={items.map((t) => ({ ...tvToPoster(t), sub: undefined, rating: undefined }))} />
            {more && (
              <button onClick={() => { tap(); setPage((p) => p + 1); }} className="mx-auto mt-7 block rounded-full bg-white/[.08] px-7 py-2.5 text-[15px] font-bold active:scale-95">
                Prikaži još
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
});
