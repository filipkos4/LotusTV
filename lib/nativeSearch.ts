"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PosterItem } from "@/components/cards";
import { useNativeScreen, type ScreenAction } from "./nativeScreen";
import { addRecent, CATALOGS, clearRecent, discoverPage, GENRES, genreArt, getRecent, isEmptyResult, loadSuggest, runSearch, TILES, YEARS, type SearchResult, type Suggest } from "./searchData";
import { dramaHref, personHref } from "./mappers";
import { hasTmdb, img, TV_GENRES, type TvListItem } from "./tmdb";
import { useSettings } from "./settings";

// Pretraga kao pravi iOS (SwiftUI) ekran. Stanje živi ovdje (izvan Reacta), pa je povratkom
// s serije sve kao prije: upit, rezultati, Otkrij i položaj (nativni ekran se samo sakrije).

interface Store {
  q: string;
  loading: boolean;
  result: SearchResult | null;
  typed: string;
  suggest: (Suggest & { q: string }) | null;
  tile: string;
  appliedG: string;
  cat: string;
  dgenre: string;
  year: string;
  page: number;
  items: TvListItem[] | null;
  more: boolean;
  dLoading: boolean;
  art: Record<number, string>;
  focus: number;
}

const st: Store = {
  q: "", loading: false, result: null, typed: "", suggest: null, tile: "", appliedG: "",
  cat: "pop", dgenre: "", year: "", page: 1, items: null, more: true, dLoading: false, art: {}, focus: 0,
};
const subs = new Set<() => void>();
function set(p: Partial<Store>) { Object.assign(st, p); subs.forEach((f) => f()); }

let dToken = 0;
function loadDiscover() {
  if (!hasTmdb()) return;
  const t = ++dToken;
  set({ dLoading: true });
  discoverPage(st.cat, st.dgenre, st.year, st.page, st.page === 1 ? [] : st.items ?? [])
    .then((r) => { if (t === dToken) set({ items: r.items, more: r.more, dLoading: false }); })
    .catch(() => { if (t === dToken) set({ items: st.items ?? [], more: false, dLoading: false }); });
}
function resetDiscover(p: Partial<Store>) {
  set({ ...p, page: 1, items: null, more: true });
  loadDiscover();
}

let sToken = 0;
function doSearch(q: string) {
  const t = ++sToken;
  if (!q) return set({ q: "", result: null, loading: false });
  set({ q, loading: true, result: null, suggest: null });
  runSearch(q)
    .then((r) => { if (t === sToken) set({ result: r, loading: false }); })
    .catch(() => { if (t === sToken) set({ result: { dramas: [], people: [], addons: [] }, loading: false }); });
}

let typeTimer: ReturnType<typeof setTimeout> | undefined;
function typed(text: string) {
  st.typed = text;
  clearTimeout(typeTimer);
  const q = text.trim();
  if (!q || q === st.q || !hasTmdb()) { if (st.suggest) set({ suggest: null }); return; }
  typeTimer = setTimeout(() => {
    loadSuggest(q).then((r) => { if (st.typed.trim() === q) set({ suggest: { ...r, q } }); }).catch(() => {});
  }, 180);
}

/** Zamjena za select na webu: otvara se kao izbornik na nativnom ekranu */
function pickGenre(id: string) {
  const on = st.tile === id;
  resetDiscover({ tile: on ? "" : id, dgenre: on ? "" : id, focus: on ? st.focus : st.focus + 1 });
}

const year = (d?: string) => d?.slice(0, 4);
const rating = (t: { vote_count?: number; vote_average?: number }) => (t.vote_count && t.vote_count >= 5 ? (t.vote_average ?? 0).toFixed(1) : null);
const rgbHex = (c: string) => "#" + c.split(" ").map((n) => Number(n).toString(16).padStart(2, "0")).join("");

function card(p: PosterItem) {
  return { href: p.href, title: p.title, poster: p.poster ?? null, sub: [p.year, p.sub].filter(Boolean).join(" · ") || null, rating: p.rating ? p.rating.toFixed(1) : null };
}
function tvCard(t: TvListItem) {
  return { href: dramaHref(t.id), title: t.name, poster: img(t.poster_path, "w342") ?? null, sub: year(t.first_air_date) ?? null, rating: rating(t) };
}

function buildState(accent: string) {
  const tmdb = hasTmdb();
  const r = st.result;
  const sg = st.suggest;
  return {
    tmdb,
    query: st.q,
    recent: getRecent().slice(0, 5),
    suggest: sg && {
      q: sg.q,
      items: [
        ...sg.tv.map((t) => ({
          id: `tv:${t.id}`, href: dramaHref(t.id), title: t.name, image: img(t.poster_path, "w92") ?? null, person: false, rating: rating(t),
          sub: ["Drama", year(t.first_air_date), t.original_name !== t.name ? t.original_name : null].filter(Boolean).join(" · "),
        })),
        ...sg.people.map((p) => ({ id: `p:${p.id}`, href: personHref(p.id), title: p.name, image: img(p.profile_path, "w92") ?? null, person: true, rating: null, sub: "Glumac" })),
      ],
    },
    loading: st.loading,
    result: r && {
      empty: isEmptyResult(r),
      top: r.top ? {
        href: dramaHref(r.top.id),
        title: r.top.name,
        image: img(r.top.backdrop_path ?? r.top.poster_path, "w780") ?? null,
        meta: [r.top.original_name !== r.top.name ? r.top.original_name : null, year(r.top.first_air_date), r.top.genre_ids?.[0] ? TV_GENRES[r.top.genre_ids[0]] : null].filter(Boolean).join(" · "),
        rating: rating(r.top),
      } : null,
      people: r.people.map((p) => ({ href: p.href, name: p.name, photo: p.photo ?? null })),
      dramas: r.dramas.map(card),
      addons: r.addons.map((g) => ({ title: g.title, items: g.items.map(card) })),
    },
    tiles: tmdb ? TILES.map((t) => ({ id: String(t.id), label: t.label, color: rgbHex(t.color), art: st.art[t.id] ?? null })) : [],
    tile: st.tile,
    discover: tmdb ? {
      cat: st.cat,
      genre: st.dgenre,
      year: st.year,
      cats: CATALOGS.map((c) => ({ id: c.id, label: c.label })),
      genres: GENRES.map((g) => ({ id: String(g), label: TV_GENRES[g] })),
      years: YEARS.map(String),
      items: st.items?.map(tvCard) ?? null,
      more: st.more,
      loading: st.dLoading,
    } : null,
    focus: st.focus,
    accent,
  };
}

/** iOS aplikacija: Pretraga kao nativni ekran. Vraća true kad je aktivan. */
export function useNativeSearch(): boolean {
  const router = useRouter();
  const params = useSearchParams();
  const urlQ = (params.get("q") ?? "").trim();
  const urlG = params.get("g") ?? "";
  const [settings] = useSettings();
  const [v, setV] = useState(0);
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    const f = () => setV((n) => n + 1);
    subs.add(f);
    return () => { subs.delete(f); };
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const state = useMemo(() => (typeof window === "undefined" ? null : buildState(settings.accent)), [v, settings.accent]);

  const onAction = ({ name, value = "" }: ScreenAction) => {
    const go = routerRef.current;
    switch (name) {
      case "type": typed(value); break;
      case "search": {
        const t = value.trim();
        addRecent(t);
        st.typed = t;
        if (t === st.q) { set({ suggest: null }); break; }
        go.replace(t ? `/search/?q=${encodeURIComponent(t)}` : "/search/", { scroll: false });
        break;
      }
      case "open": addRecent(st.typed || st.q); if (value) go.push(value); break;
      case "recentClear": clearRecent(); set({}); break;
      case "genre": pickGenre(value); break;
      case "cat": resetDiscover({ cat: value }); break;
      case "dgenre": resetDiscover({ dgenre: value, tile: TILES.some((t) => String(t.id) === value) ? value : "" }); break;
      case "year": resetDiscover({ year: value }); break;
      case "more": if (st.more && !st.dLoading) { st.page += 1; loadDiscover(); } break;
    }
  };
  const [native] = useNativeScreen("LotusSearch", state, onAction);

  // upit iz adrese (?q=), npr. povratak natrag ili nova pretraga
  useEffect(() => {
    if (!native) return;
    if (urlQ !== st.q || (urlQ && !st.result && !st.loading)) doSearch(urlQ);
  }, [native, urlQ]);

  // žanr iz adrese (?g=, s oznake žanra na seriji)
  useEffect(() => {
    if (!native || urlG === st.appliedG) return;
    st.appliedG = urlG;
    if (urlG && urlG !== st.tile) pickGenre(urlG);
  }, [native, urlG]);

  // Otkrij i slike žanrova: jednom
  useEffect(() => {
    if (!native || !hasTmdb()) return;
    if (st.items === null && !st.dLoading) loadDiscover();
    if (!Object.keys(st.art).length) void genreArt().then((art) => set({ art }));
  }, [native]);

  return native;
}
