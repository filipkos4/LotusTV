"use client";

import { getStreams, getSubtitles } from "./addons/api";
import { resolveWatch } from "./resolve";
import { pickBest, sortStreams } from "./streams";
import { getSeriesPrefs } from "./seriesPrefs";
import { getSettings } from "./settings";

/**
 * Pripremi epizodu unaprijed (pred kraj trenutne): podaci epizode, izvori i titlovi
 * za izvor koji će se automatski odabrati. Kad krene "Sljedeća", sve je već tu.
 */
export async function prepareEpisode(type: string, metaId: string, videoId: string) {
  resolveWatch(type, metaId, videoId).catch(() => {});
  const groups = await getStreams(type, videoId).catch(() => []);
  const entries = sortStreams(groups.flatMap((g) => g.items.map((stream) => ({ stream, addon: g.addon }))));
  const best = pickBest(entries, getSeriesPrefs(metaId), getSettings().preferredQuality);
  if (!best) return;
  // isti dodatni podaci kao kad se izvor stvarno pusti (vidi WatchClient)
  const extra: Record<string, string> = {};
  const bh = best.stream.behaviorHints;
  if (bh?.filename) extra.filename = bh.filename;
  if (bh?.videoSize) extra.videoSize = String(bh.videoSize);
  await getSubtitles(type, videoId, extra).catch(() => {});
}

/** Je li vrijeme za pripremu sljedeće: zadnjih 10 minuta ili nakon 75 % */
export const nearEnd = (time: number, duration: number) =>
  duration > 60 && time > 30 && (duration - time < 600 || time / duration > 0.75);
