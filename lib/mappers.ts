import { img, TV_GENRES, type TvListItem } from "./tmdb";
import type { PosterItem } from "@/components/cards";
import type { MetaPreview } from "./addons/types";

export const dramaHref = (id: number) => `/drama/${id}`;
export const personHref = (id: number) => `/person/${id}`;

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
    href: `/title/${encodeURIComponent(m.type)}/${encodeURIComponent(m.id)}`,
    title: m.name,
    poster: m.poster,
    year: m.releaseInfo,
    rating: m.imdbRating ? Number(m.imdbRating) : undefined,
  };
}
