import type { Stream, Subtitle } from "./addons/types";
import { getSettings, LANG_ALIASES } from "./settings";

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
  slv: "Slovenski", sl: "Slovenski", de: "Njemački", it: "Talijanski", es: "Španjolski", fr: "Francuski", ko: "Korejski", ja: "Japanski", ru: "Ruski", tr: "Turski", eng: "Engleski", en: "Engleski", chi: "Kineski", zho: "Kineski", zh: "Kineski", ze: "Kineski/Engleski",
  kor: "Korejski", jpn: "Japanski", ger: "Njemački", deu: "Njemački", fre: "Francuski", fra: "Francuski",
  spa: "Španjolski", ita: "Talijanski", por: "Portugalski", pob: "Portugalski (BR)", rus: "Ruski", tur: "Turski",
  ara: "Arapski", pol: "Poljski", hun: "Mađarski", rum: "Rumunjski", ron: "Rumunjski", vie: "Vijetnamski",
  tha: "Tajlandski", ind: "Indonezijski", may: "Malajski", msa: "Malajski", mac: "Makedonski", mkd: "Makedonski",
};
export const langName = (code: string) => LANGS[code?.toLowerCase()] ?? code;

/** Redoslijed jezika titlova iz postavki (s 2- i 3-slovnim kodovima) */
export function subLangOrder(): string[] {
  return getSettings().subLangs.flatMap((l) => LANG_ALIASES[l] ?? [l]);
}
/** Zadani redoslijed (za grupiranje) */
export const DEFAULT_SUB_LANGS = ["hrv", "hr", "bos", "bs", "scc", "srp", "sr", "eng", "en"];

const SUB_PREF_KEY = "lotus:subLang";
export const getSubPref = () => (typeof window !== "undefined" ? localStorage.getItem(SUB_PREF_KEY) : null);
export const setSubPref = (lang: string | null) => localStorage.setItem(SUB_PREF_KEY, lang ? lang.toLowerCase() : "off");

/** Odaberi titl: zadnji jezik koji si koristio, zatim redoslijed iz Postavki */
export function pickSubtitle<T extends Subtitle>(subs: T[], seriesLang?: string): T | null {
  if (!getSettings().subAuto) return null;
  const saved = seriesLang ?? getSubPref();
  if (saved === "off") return null;
  const base = subLangOrder();
  const order = saved ? [saved, ...base] : base;
  for (const lang of order) {
    const s = subs.find((x) => x.lang?.toLowerCase() === lang);
    if (s) return s;
  }
  return null;
}

export function langPriority(l: string | undefined) {
  const i = subLangOrder().indexOf((l ?? "").toLowerCase());
  return i < 0 ? 99 : i;
}

/** Titlovi poredani po jeziku (redoslijed iz Postavki, pa ostali) s oznakama "Hrvatski #1" */
export function labelSubtitles<T extends Subtitle>(subs: T[]): (T & { label: string })[] {
  const counts: Record<string, number> = {};
  return [...subs]
    .sort((a, b) => langPriority(a.lang) - langPriority(b.lang) || langName(a.lang).localeCompare(langName(b.lang)))
    .map((s) => {
      const k = s.lang?.toLowerCase() ?? "?";
      counts[k] = (counts[k] ?? 0) + 1;
      return { ...s, label: `${langName(s.lang)} #${counts[k]}` };
    });
}

/** Najbolji izvor za "Pusti jednim dodirom": isti addon i kvaliteta kao zadnji put za ovu seriju, inače željena kvaliteta */
export function pickBest<T extends { stream: Stream; addon: string }>(
  entries: T[],
  pref: { addon?: string; quality?: string; bingeGroup?: string },
  preferredQuality: string,
): T | null {
  const direct = entries.filter((e) => playKind(e.stream) === "direct");
  if (!direct.length) return null;
  return (
    (pref.bingeGroup && direct.find((e) => e.stream.behaviorHints?.bingeGroup === pref.bingeGroup)) ||
    (pref.addon && pref.quality && direct.find((e) => e.addon === pref.addon && quality(e.stream) === pref.quality)) ||
    direct.find((e) => quality(e.stream) === (pref.quality ?? preferredQuality)) ||
    direct.find((e) => quality(e.stream) === preferredQuality) ||
    direct[0]
  );
}
