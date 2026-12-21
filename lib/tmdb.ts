import { cached, getJson, persistCached } from "./http";
import { getSettings } from "./settings";

// TMDB: posteri, opisi, glumci s fotografijama, epizode sa slikama.
// Ključ: upiše se u aplikaciji (Postavke) ili pri izradi u .env.local kao NEXT_PUBLIC_TMDB_API_KEY.
// Radi i "API Key" i "API Read Access Token".
const BASE = process.env.NEXT_PUBLIC_TMDB_API_BASE ?? "https://api.themoviedb.org/3";
const IMG = process.env.NEXT_PUBLIC_TMDB_IMAGE_BASE ?? "https://image.tmdb.org/t/p";
const KEY_STORAGE = "lotus:tmdbKey";

export function tmdbKey(): string | undefined {
  const local = typeof window !== "undefined" ? localStorage.getItem(KEY_STORAGE)?.trim() : undefined;
  return local || process.env.NEXT_PUBLIC_TMDB_API_KEY?.trim() || undefined;
}
export function setTmdbKey(key: string) {
  if (key.trim()) localStorage.setItem(KEY_STORAGE, key.trim());
  else localStorage.removeItem(KEY_STORAGE);
}
export const hasTmdb = () => Boolean(tmdbKey());

type ImgSize = "w92" | "w185" | "w300" | "w342" | "w500" | "w780" | "w1280" | "original" | "h632";
export const img = (path: string | null | undefined, size: ImgSize = "w342") => (path ? `${IMG}/${size}${path}` : undefined);

async function tmdb<T>(path: string, params: Record<string, string | number | undefined> = {}, ttlSec = 21600, persist = true): Promise<T> {
  const key = tmdbKey();
  if (!key) throw new Error("TMDB ključ nije postavljen");
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  const bearer = key.startsWith("eyJ");
  if (!bearer) url.searchParams.set("api_key", key);
  const u = url.toString();
  const load = () => getJson<T>(u, bearer ? { Authorization: `Bearer ${key}` } : {});
  if (!persist) return cached(u, ttlSec * 1000, load);
  // ključ za spremanje bez API ključa (da se ne sprema uz svaki zapis)
  const store = new URL(u);
  store.searchParams.delete("api_key");
  return persistCached(`tmdb:${store.pathname}${store.search}`, ttlSec * 1000, load);
}

/** Provjera ključa (za Postavke) */
export async function testTmdb(): Promise<boolean> {
  try { await tmdb("/configuration", {}, 1, false); return true; } catch { return false; }
}

// ---------- tipovi (samo polja koja koristimo) ----------
export interface TvListItem {
  id: number;
  name: string;
  original_name?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
  first_air_date?: string;
  vote_average?: number;
  vote_count?: number;
  genre_ids?: number[];
  origin_country?: string[];
  popularity?: number;
}

interface Translation {
  iso_639_1: string;
  iso_3166_1: string;
  data: { name?: string; title?: string; overview?: string; biography?: string };
}

export interface CastMember {
  id: number;
  name: string;
  original_name?: string;
  profile_path?: string | null;
  roles?: { character: string; episode_count: number }[];
  character?: string;
  total_episode_count?: number;
  order?: number;
}

interface TvDetails extends TvListItem {
  tagline?: string;
  genres: { id: number; name: string }[];
  number_of_seasons: number;
  number_of_episodes: number;
  status?: string;
  networks?: { id: number; name: string; logo_path?: string | null }[];
  seasons: { season_number: number; name: string; episode_count: number; poster_path?: string | null; air_date?: string }[];
  episode_run_time?: number[];
  external_ids?: { imdb_id?: string | null };
  aggregate_credits?: { cast: CastMember[] };
  recommendations?: { results: TvListItem[] };
  similar?: { results: TvListItem[] };
  translations?: { translations: Translation[] };
  images?: { logos: { file_path: string; iso_639_1: string | null }[]; posters?: { file_path: string; iso_639_1: string | null }[] };
  videos?: { results: { key: string; site: string; type: string; official?: boolean; iso_639_1?: string }[] };
  next_episode_to_air?: { season_number: number; episode_number: number; air_date?: string; name?: string } | null;
  last_episode_to_air?: { season_number: number; episode_number: number; air_date?: string; name?: string } | null;
}

export interface Episode {
  id: number;
  name: string;
  overview?: string;
  episode_number: number;
  season_number: number;
  still_path?: string | null;
  air_date?: string;
  runtime?: number;
  vote_average?: number;
}

export interface PersonCredit extends TvListItem {
  character?: string;
  episode_count?: number;
  media_type?: "tv" | "movie";
  title?: string;
  release_date?: string;
}

interface Person {
  id: number;
  name: string;
  also_known_as?: string[];
  biography?: string;
  birthday?: string | null;
  place_of_birth?: string | null;
  profile_path?: string | null;
  known_for_department?: string;
  tv_credits?: { cast: PersonCredit[] };
  translations?: { translations: Translation[] };
  images?: { profiles: { file_path: string }[] };
}

// ---------- prijevodi: hrvatski → bosanski/srpski → engleski ----------
const LANG_ORDER = ["hr", "bs", "sr"];
function translated(t: Translation[] | undefined, field: "overview" | "biography" | "name"): string | undefined {
  if (getSettings().descLang === "en") return undefined;
  for (const lang of LANG_ORDER) {
    const v = t?.find((x) => x.iso_639_1 === lang)?.data?.[field];
    if (v) return v;
  }
  return undefined;
}

/** YouTube trailer: službeni trailer, pa teaser, pa bilo koji */
function pickTrailer(v?: { key: string; site: string; type: string; official?: boolean }[]) {
  const yt = (v ?? []).filter((x) => x.site === "YouTube");
  return (yt.find((x) => x.type === "Trailer" && x.official) ?? yt.find((x) => x.type === "Trailer") ?? yt.find((x) => x.type === "Teaser") ?? yt[0])?.key;
}

// ---------- API ----------
/** Redovi na početnoj (u Postavkama se mogu sakriti) */
export const HOME_ROW_TITLES = ["Popularno sada", "Nove drame", "Najbolje ocijenjene", "Fantastika i xianxia", "Akcija i wuxia", "Misterij i krimi", "Komedija"];

export const TV_GENRES: Record<number, string> = {
  10759: "Akcija i avantura", 16: "Animacija", 35: "Komedija", 80: "Krimi", 99: "Dokumentarni", 18: "Drama",
  10751: "Obiteljski", 10762: "Dječji", 9648: "Misterij", 10763: "Vijesti", 10764: "Reality", 10765: "Fantastika",
  10766: "Sapunica", 10767: "Talk show", 10768: "Rat i politika", 37: "Vestern",
};

/** Kineske serije (TMDB discover) */
export async function discoverCDramas(params: Record<string, string | number | undefined> = {}) {
  const r = await tmdb<{ results: TvListItem[] }>("/discover/tv", {
    language: "en-US",
    with_origin_country: "CN",
    with_original_language: "zh",
    without_genres: "16,10767,10764,10763,99",
    sort_by: "popularity.desc",
    ...params,
  });
  return r.results;
}

export async function homeRows() {
  const today = new Date().toISOString().slice(0, 10);
  const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  const rows: { title: string; params: Record<string, string | number> }[] = [
    { title: "Popularno sada", params: {} },
    { title: "Nove drame", params: { sort_by: "first_air_date.desc", "first_air_date.lte": today, "first_air_date.gte": yearAgo, "vote_count.gte": 3 } },
    { title: "Najbolje ocijenjene", params: { sort_by: "vote_average.desc", "vote_count.gte": 80 } },
    { title: "Fantastika i xianxia", params: { with_genres: 10765 } },
    { title: "Akcija i wuxia", params: { with_genres: 10759 } },
    { title: "Misterij i krimi", params: { with_genres: "9648|80" } },
    { title: "Komedija", params: { with_genres: 35 } },
  ];
  const res = await Promise.allSettled(rows.map((r) => discoverCDramas(r.params)));
  return rows
    .map((r, i) => ({ title: r.title, items: res[i].status === "fulfilled" ? (res[i] as PromiseFulfilledResult<TvListItem[]>).value : [] }))
    .filter((r) => r.items.length > 0);
}

export async function getTv(id: number | string) {
  const tv = await tmdb<TvDetails>(`/tv/${id}`, {
    language: "en-US",
    append_to_response: "aggregate_credits,external_ids,recommendations,similar,translations,images,videos",
    include_image_language: "en,zh,null",
    include_video_language: "en,zh,null",
  });
  return {
    ...tv,
    overview: translated(tv.translations?.translations, "overview") || tv.overview,
    /** plakat bez natpisa (naslov preko njega crta aplikacija) */
    cleanPoster: tv.images?.posters?.find((p) => p.iso_639_1 === null)?.file_path,
    logo: tv.images?.logos.find((l) => l.iso_639_1 === "en")?.file_path ?? tv.images?.logos[0]?.file_path,
    trailer: pickTrailer(tv.videos?.results),
  };
}

export async function getSeason(tvId: number | string, season: number) {
  const s = await tmdb<{ episodes: Episode[]; name: string; overview?: string }>(`/tv/${tvId}/season/${season}`, { language: "en-US" });
  return s;
}

export async function getPerson(id: number | string) {
  const p = await tmdb<Person>(`/person/${id}`, { language: "en-US", append_to_response: "tv_credits,translations,images" });
  return { ...p, biography: translated(p.translations?.translations, "biography") || p.biography };
}

/** IMDb ID (tt…) → TMDB ID serije */
export async function findByImdb(imdbId: string): Promise<number | null> {
  const r = await tmdb<{ tv_results: { id: number }[] }>(`/find/${imdbId}`, { external_source: "imdb_id" }, 604800);
  return r.tv_results[0]?.id ?? null;
}

export async function searchTv(query: string) {
  const r = await tmdb<{ results: TvListItem[] }>("/search/tv", { query, language: "en-US" }, 3600, false);
  // kineske serije prve
  return r.results.sort((a, b) => Number(b.origin_country?.includes("CN") ?? 0) - Number(a.origin_country?.includes("CN") ?? 0));
}

export async function searchPeople(query: string) {
  const r = await tmdb<{ results: { id: number; name: string; profile_path?: string | null; known_for_department?: string; popularity?: number }[] }>(
    "/search/person", { query, language: "en-US" }, 3600, false);
  return r.results.filter((p) => p.known_for_department === "Acting" || p.profile_path);
}

/** Serija s izračunatim logom i trailerom (rezultat getTv). */
export type TvFull = Awaited<ReturnType<typeof getTv>>;
