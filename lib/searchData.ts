import type { PosterItem } from "@/components/cards";
import { search } from "./addons/catalog";
import { discoverCDramas, hasTmdb, img, searchPeople, searchTv, type TvListItem } from "./tmdb";
import { metaToPoster, personHref, tvToPoster } from "./mappers";

interface PersonItem {
  href: string;
  name: string;
  photo?: string;
  role?: string;
}

// Podaci za Pretragu (web i nativni ekran): pretraživanje, nedavno, žanrovi, Otkrij.

export type SearchResult = { top?: TvListItem; dramas: PosterItem[]; people: PersonItem[]; addons: { title: string; items: PosterItem[] }[] };

export async function runSearch(q: string): Promise<SearchResult> {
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

export const isEmptyResult = (r: SearchResult) => !r.top && !r.dramas.length && !r.people.length && !r.addons.length;

// ---------- nedavne pretrage ----------
const RECENT = "lotus:recentSearch";
export const getRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT) ?? "[]"); } catch { return []; } };
export const clearRecent = () => localStorage.removeItem(RECENT);
export function addRecent(q: string) {
  const v = q.trim();
  if (v.length < 2) return;
  localStorage.setItem(RECENT, JSON.stringify([v, ...getRecent().filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, 8)));
}

// ---------- prijedlozi dok tipkaš ----------
export type Suggest = { tv: TvListItem[]; people: { id: number; name: string; profile_path?: string | null }[] };
export const loadSuggest = (q: string): Promise<Suggest> =>
  Promise.all([searchTv(q).catch(() => []), q.length >= 3 ? searchPeople(q).catch(() => []) : []])
    .then(([tv, people]) => ({ tv: tv.slice(0, 6), people: people.slice(0, 3) }));

// ---------- žanrovi: pločice sa slikom najpopularnije drame tog žanra ----------
export const TILES: { id: number; label: string; color: string }[] = [
  { id: 10765, label: "Fantastika", color: "124 58 237" },
  { id: 10759, label: "Akcija i wuxia", color: "220 38 38" },
  { id: 18, label: "Drama", color: "219 39 119" },
  { id: 35, label: "Komedija", color: "217 119 6" },
  { id: 9648, label: "Misterij", color: "8 145 178" },
  { id: 80, label: "Krimi", color: "71 85 105" },
  { id: 10768, label: "Povijest i politika", color: "180 83 9" },
  { id: 10766, label: "Sapunica", color: "225 29 72" },
];

let artCache: Promise<Record<number, string>> | null = null;
/** Slika za svaku pločicu (jednom po pokretanju) */
export function genreArt(): Promise<Record<number, string>> {
  artCache ??= Promise.all(TILES.map((t) => discoverCDramas({ with_genres: t.id, "vote_count.gte": 10 }).catch(() => [] as TvListItem[]))).then((lists) => {
    const used = new Set<number>();
    const out: Record<number, string> = {};
    lists.forEach((list, i) => {
      const pick = list.find((x) => x.backdrop_path && !used.has(x.id));
      if (pick) { used.add(pick.id); out[TILES[i].id] = img(pick.backdrop_path, "w780")!; }
    });
    if (!Object.keys(out).length) artCache = null;
    return out;
  });
  return artCache;
}

// ---------- Otkrij: katalog + žanr + godina ----------
export const CATALOGS: { id: string; label: string; params: () => Record<string, string | number> }[] = [
  { id: "pop", label: "Popularno", params: () => ({}) },
  { id: "new", label: "Najnovije", params: () => ({ sort_by: "first_air_date.desc", "first_air_date.lte": new Date().toISOString().slice(0, 10), "vote_count.gte": 2 }) },
  { id: "top", label: "Najbolje ocijenjeno", params: () => ({ sort_by: "vote_average.desc", "vote_count.gte": 50 }) },
  { id: "votes", label: "Najviše glasova", params: () => ({ sort_by: "vote_count.desc" }) },
];
export const GENRES = [10765, 10759, 18, 35, 9648, 80, 10768, 10766, 10751];
export const YEARS = Array.from({ length: 12 }, (_, i) => new Date().getFullYear() - i);

/** Jedna stranica Otkrij; vraća nove stavke (bez onih koje već imamo) i ima li još */
export async function discoverPage(cat: string, genre: string, year: string, page: number, have: TvListItem[]) {
  const c = CATALOGS.find((x) => x.id === cat) ?? CATALOGS[0];
  const r = await discoverCDramas({ ...c.params(), page, ...(genre ? { with_genres: genre } : {}), ...(year ? { first_air_date_year: year } : {}) });
  const seen = new Set(have.map((x) => x.id));
  return { items: [...have, ...r.filter((x) => !seen.has(x.id))], more: r.length >= 20 };
}
