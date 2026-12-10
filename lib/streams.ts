import type { Stream } from "./addons/types";

export type Quality = "4K" | "1080p" | "720p" | "480p" | "?";
const ORDER: Quality[] = ["4K", "1080p", "720p", "480p", "?"];

export function streamText(s: Stream) {
  return [s.name, s.title, s.description, s.behaviorHints?.filename].filter(Boolean).join(" ");
}

export function quality(s: Stream): Quality {
  const t = streamText(s);
  if (/2160p|\b4k\b|\buhd\b/i.test(t)) return "4K";
  if (/1080p|\bfhd\b/i.test(t)) return "1080p";
  if (/720p/i.test(t)) return "720p";
  if (/480p|\bsd\b/i.test(t)) return "480p";
  return "?";
}

/** Može li se stream pustiti u našem playeru */
export function playKind(s: Stream): "direct" | "youtube" | "external" | "torrent" {
  if (s.url) return "direct";
  if (s.ytId) return "youtube";
  if (s.externalUrl) return "external";
  return "torrent";
}

/** Upozorenja: formati koje preglednik često ne može pustiti */
export function browserWarning(s: Stream): string | null {
  const t = streamText(s);
  if (s.behaviorHints?.proxyHeaders?.request) return "Traži posebna zaglavlja, pa vjerojatno radi samo u VLC-u";
  if (/\b(hevc|x265|h\.?265)\b/i.test(t)) return "HEVC/x265: radi u Edgeu i Safariju, u Chromeu ovisi o grafičkoj kartici";
  if (/\b(dts|truehd|atmos)\b/i.test(t)) return "DTS/TrueHD zvuk: preglednik ga možda neće pustiti";
  if (s.behaviorHints?.notWebReady) return "Addon kaže da nije prilagođeno pregledniku";
  return null;
}

export function sortStreams<T extends { stream: Stream }>(list: T[]): T[] {
  const kindRank = { direct: 0, youtube: 1, external: 2, torrent: 3 };
  return [...list].sort(
    (a, b) =>
      kindRank[playKind(a.stream)] - kindRank[playKind(b.stream)] ||
      ORDER.indexOf(quality(a.stream)) - ORDER.indexOf(quality(b.stream)),
  );
}

/** Nazivi jezika: OpenSubtitles koristi ISO 639-2 kodove */
export const LANGS: Record<string, string> = {
  hrv: "Hrvatski", hr: "Hrvatski", scc: "Srpski", srp: "Srpski", sr: "Srpski", bos: "Bosanski", bs: "Bosanski",
  slv: "Slovenski", eng: "Engleski", en: "Engleski", chi: "Kineski", zho: "Kineski", zh: "Kineski", ze: "Kineski/Engleski",
  kor: "Korejski", jpn: "Japanski", ger: "Njemački", deu: "Njemački", fre: "Francuski", fra: "Francuski",
  spa: "Španjolski", ita: "Talijanski", por: "Portugalski", pob: "Portugalski (BR)", rus: "Ruski", tur: "Turski",
  ara: "Arapski", pol: "Poljski", hun: "Mađarski", rum: "Rumunjski", ron: "Rumunjski", vie: "Vijetnamski",
  tha: "Tajlandski", ind: "Indonezijski", may: "Malajski", msa: "Malajski", mac: "Makedonski", mkd: "Makedonski",
};
export const langName = (code: string) => LANGS[code?.toLowerCase()] ?? code;

/** Redoslijed jezika titlova: prvi koji postoji se uključuje automatski */
export const DEFAULT_SUB_LANGS = ["hrv", "hr", "bos", "bs", "scc", "srp", "sr", "eng", "en"];
