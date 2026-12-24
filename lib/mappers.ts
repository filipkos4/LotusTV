import { img, TV_GENRES, type TvListItem } from "./tmdb";
import type { MetaPreview } from "./addons/types";

export interface PosterItem {
  href: string;
  title: string;
  poster?: string;
  year?: string;
  rating?: number;
  sub?: string;
}

// Sve rute koriste ?parametre, pa se aplikacija može izvesti kao statični paket (iOS)
export const dramaHref = (id: number | string) => `/drama/?id=${id}`;
export const personHref = (id: number | string) => `/person/?id=${id}`;
export const titleHref = (type: string, id: string) => `/title/?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}`;
export const watchHref = (type: string, metaId: string, videoId: string, auto = false) =>
  `/watch/?type=${encodeURIComponent(type)}&id=${encodeURIComponent(metaId)}&v=${encodeURIComponent(videoId)}${auto ? "&auto=1" : ""}`;

export function tvToPoster(t: TvListItem, sub?: string): PosterItem {
  return {
    href: dramaHref(t.id),
    title: t.name,
    poster: img(t.poster_path, "w342"),
    year: t.first_air_date?.slice(0, 4),
    rating: t.vote_count && t.vote_count >= 5 ? t.vote_average : undefined,
    sub: sub ?? (t.genre_ids?.[0] ? TV_GENRES[t.genre_ids[0]] : undefined),
  };
}

export function metaToPoster(m: MetaPreview): PosterItem {
  return {
    href: titleHref(m.type, m.id),
    title: m.name,
    poster: m.poster,
    year: m.releaseInfo,
    rating: m.imdbRating ? Number(m.imdbRating) : undefined,
  };
}
