import { callResource, fanOut, supports } from "./client";
import { addonKey, getEnabledAddons } from "./store";
import type { AddonResult, Stream, Subtitle } from "./types";

const streamCache = new Map<string, { at: number; p: Promise<AddonResult<Stream>[]> }>();
const STREAM_TTL = 15 * 60 * 1000; // debrid linkovi vrijede neko vrijeme

/** Izvori iz svih addona (s predmemorijom, pa sljedeća epizoda krene odmah) */
export function getStreams(type: string, id: string): Promise<AddonResult<Stream>[]> {
  const key = `${type}|${id}`;
  const hit = streamCache.get(key);
  if (hit && Date.now() - hit.at < STREAM_TTL) return hit.p;
  const p = fetchStreams(type, id);
  streamCache.set(key, { at: Date.now(), p });
  // ako nijedan addon nije odgovorio, ne pamti
  p.then((r) => { if (r.every((g) => g.error || !g.items.length)) streamCache.delete(key); }, () => streamCache.delete(key));
  return p;
}

/** Zaboravi spremljene izvore (gumb za osvježavanje) */
export function forgetStreams(type: string, id: string) {
  streamCache.delete(`${type}|${id}`);
}

/** Unaprijed dohvati izvore (npr. za sljedeću epizodu dok gledaš ovu) */
export function prefetchStreams(type: string, id: string) {
  getStreams(type, id).catch(() => {});
}

async function fetchStreams(type: string, id: string): Promise<AddonResult<Stream>[]> {
  const addons = getEnabledAddons().filter((a) => supports(a, "stream", type, id));
  const results = await fanOut(addons, (a) => callResource<{ streams?: Stream[] }>(a, "stream", type, id));
  return results.map((r) => ({ addon: r.addon.manifest.name, addonId: addonKey(r.addon), items: r.value?.streams ?? [], error: r.error }));
}

const subCache = new Map<string, { at: number; p: Promise<AddonResult<Subtitle>[]> }>();
const SUB_TTL = 30 * 60 * 1000;

/** Titlovi iz svih addona (filename/videoSize poboljšavaju podudaranje); pamte se 30 min */
export function getSubtitles(type: string, id: string, extra?: Record<string, string>): Promise<AddonResult<Subtitle>[]> {
  const hasExtra = !!extra && Object.keys(extra).length > 0;
  const key = `${type}|${id}|${hasExtra ? JSON.stringify(extra) : ""}`;
  const hit = subCache.get(key);
  if (hit && Date.now() - hit.at < SUB_TTL) return hit.p;
  const p = fetchSubtitles(type, id, hasExtra ? extra : undefined);
  subCache.set(key, { at: Date.now(), p });
  p.then((r) => { if (r.every((g) => g.error)) subCache.delete(key); }, () => subCache.delete(key));
  return p;
}

async function fetchSubtitles(type: string, id: string, extra?: Record<string, string>): Promise<AddonResult<Subtitle>[]> {
  const addons = getEnabledAddons().filter((a) => supports(a, "subtitles", type, id));
  const results = await fanOut(addons, (a) => callResource<{ subtitles?: Subtitle[] }>(a, "subtitles", type, id, extra));
  return results.map((r) => ({ addon: r.addon.manifest.name, addonId: addonKey(r.addon), items: r.value?.subtitles ?? [], error: r.error }));
}
