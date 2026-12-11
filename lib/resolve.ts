import { getMeta } from "./addons/catalog";
import { findByImdb, getSeason, getTv, hasTmdb, img } from "./tmdb";
import { dramaHref, titleHref } from "./mappers";

export interface WatchInfo {
  name: string;
  backdrop?: string;
  seriesPoster?: string;
  /** pozadina serije i logo (naslov kao slika) */
  background?: string;
  logo?: string;
  label?: string;
  episodeTitle?: string;
  backHref: string;
  next?: { videoId: string; label: string };
  /** epizode iste sezone (popis u playeru) */
  episodes?: { videoId: string; label: string; title: string; still?: string }[];
}

/** Podaci za stranicu gledanja: TMDB ako postoji, inače addon (Cinemeta) */
export async function resolveWatch(type: string, metaId: string, videoId: string): Promise<WatchInfo | null> {
  if (hasTmdb() && type === "series") {
    const tmdbId = metaId.startsWith("tmdb:") ? Number(metaId.slice(5)) : metaId.startsWith("tt") ? await findByImdb(metaId).catch(() => null) : null;
    if (tmdbId) {
      try {
        const tv = await getTv(tmdbId);
        const parts = videoId.split(":");
        const s = Number(parts.at(-2)), e = Number(parts.at(-1));
        const season = await getSeason(tmdbId, s).catch(() => null);
        const ep = season?.episodes.find((x) => x.episode_number === e);
        let next: WatchInfo["next"];
        if (season?.episodes.some((x) => x.episode_number === e + 1)) next = { videoId: `${metaId}:${s}:${e + 1}`, label: `S${s} E${e + 1}` };
        else if (tv.seasons.some((x) => x.season_number === s + 1 && x.episode_count > 0)) next = { videoId: `${metaId}:${s + 1}:1`, label: `S${s + 1} E1` };
        return {
          name: tv.name,
          backdrop: img(ep?.still_path, "w1280") ?? img(tv.backdrop_path, "w1280"),
          seriesPoster: img(tv.poster_path, "w342"),
          background: img(tv.backdrop_path, "w1280") ?? img(ep?.still_path, "w1280"),
          logo: img(tv.logo, "w500"),
          label: Number.isFinite(s) && Number.isFinite(e) ? `S${s} E${e}` : undefined,
          episodeTitle: ep?.name && !/^Episode \d+$/i.test(ep.name) ? ep.name : undefined,
          backHref: dramaHref(tmdbId),
          next,
          episodes: season?.episodes.map((x) => ({
            videoId: `${metaId}:${s}:${x.episode_number}`,
            label: `S${s} E${x.episode_number}`,
            title: x.name && !/^Episode \d+$/i.test(x.name) ? x.name : `Epizoda ${x.episode_number}`,
            still: img(x.still_path, "w300"),
          })),
        };
      } catch { /* pada na addone */ }
    }
  }

  const meta = await getMeta(type, metaId);
  if (!meta) return null;
  const eps = (meta.videos ?? [])
    .filter((v) => v.episode !== undefined)
    .sort((a, b) => ((a.season || 999) - (b.season || 999)) || (a.episode ?? 0) - (b.episode ?? 0));
  const idx = eps.findIndex((v) => v.id === videoId);
  const cur = idx >= 0 ? eps[idx] : undefined;
  const nx = idx >= 0 ? eps[idx + 1] : undefined;
  const t = cur?.name ?? cur?.title;
  return {
    name: meta.name,
    backdrop: meta.background ?? meta.poster,
    seriesPoster: meta.poster,
    background: meta.background,
    logo: meta.logo,
    label: cur ? `S${cur.season} E${cur.episode}` : undefined,
    episodeTitle: t && !/^episode \d+$/i.test(t) ? t : undefined,
    backHref: titleHref(type, metaId),
    next: nx ? { videoId: nx.id, label: `S${nx.season} E${nx.episode}` } : undefined,
    episodes: eps
      .filter((v) => !cur || v.season === cur.season)
      .map((v) => ({ videoId: v.id, label: `S${v.season} E${v.episode}`, title: v.name ?? v.title ?? `Epizoda ${v.episode}`, still: v.thumbnail })),
  };
}
