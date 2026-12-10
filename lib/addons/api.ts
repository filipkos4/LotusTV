import { callResource, fanOut, supports } from "./client";
import { addonKey, getEnabledAddons } from "./store";
import type { AddonResult, Stream, Subtitle } from "./types";

/** Izvori iz svih addona za epizodu/film */
export async function getStreams(type: string, id: string): Promise<AddonResult<Stream>[]> {
  const addons = getEnabledAddons().filter((a) => supports(a, "stream", type, id));
  const results = await fanOut(addons, (a) => callResource<{ streams?: Stream[] }>(a, "stream", type, id));
  return results.map((r) => ({ addon: r.addon.manifest.name, addonId: addonKey(r.addon), items: r.value?.streams ?? [], error: r.error }));
}

/** Titlovi iz svih addona (filename/videoSize poboljšavaju podudaranje) */
export async function getSubtitles(type: string, id: string, extra?: Record<string, string>): Promise<AddonResult<Subtitle>[]> {
  const addons = getEnabledAddons().filter((a) => supports(a, "subtitles", type, id));
  const hasExtra = extra && Object.keys(extra).length > 0;
  const results = await fanOut(addons, (a) => callResource<{ subtitles?: Subtitle[] }>(a, "subtitles", type, id, hasExtra ? extra : undefined));
  return results.map((r) => ({ addon: r.addon.manifest.name, addonId: addonKey(r.addon), items: r.value?.subtitles ?? [], error: r.error }));
}
