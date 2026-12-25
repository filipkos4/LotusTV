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

/** AV1 VLC dekodira samo procesorom, pa kod visokih razlučivosti zna preskakati slike */
const isAv1 = (s: Stream) => (/\bav1\b/i.test(streamText(s)) ? 1 : 0);

export function sortStreams<T extends { stream: Stream }>(list: T[]): T[] {
  const kindRank = { direct: 0, youtube: 1, external: 2, torrent: 3 };
  return [...list].sort(
    (a, b) =>
      kindRank[playKind(a.stream)] - kindRank[playKind(b.stream)] ||
      ORDER.indexOf(quality(a.stream)) - ORDER.indexOf(quality(b.stream)) ||
      isAv1(a.stream) - isAv1(b.stream),
  );
}

/** Nazivi jezika: OpenSubtitles koristi ISO 639-2 kodove */
const LANGS: Record<string, string> = {
  hrv: "Hrvatski", hr: "Hrvatski", scc: "Srpski", srp: "Srpski", sr: "Srpski", bos: "Bosanski", bs: "Bosanski",
  slv: "Slovenski", sl: "Slovenski", de: "Njemački", it: "Talijanski", es: "Španjolski", fr: "Francuski", ko: "Korejski", ja: "Japanski", ru: "Ruski", tr: "Turski", eng: "Engleski", en: "Engleski", chi: "Kineski", zho: "Kineski", zh: "Kineski", ze: "Kineski/Engleski",
  kor: "Korejski", jpn: "Japanski", ger: "Njemački", deu: "Njemački", fre: "Francuski", fra: "Francuski",
  spa: "Španjolski", ita: "Talijanski", por: "Portugalski", pob: "Portugalski (BR)", rus: "Ruski", tur: "Turski",
  ara: "Arapski", pol: "Poljski", hun: "Mađarski", rum: "Rumunjski", ron: "Rumunjski", vie: "Vijetnamski",
  tha: "Tajlandski", ind: "Indonezijski", may: "Malajski", msa: "Malajski", mac: "Makedonski", mkd: "Makedonski",
};
/** Engleski nazivi koje neki addoni šalju umjesto koda */
const LANG_WORDS: Record<string, string> = { english: "eng", croatian: "hrv", bosnian: "bos", serbian: "srp", slovenian: "slv", chinese: "chi" };

/** Jedan ključ po jeziku: "en", "eng", "en-US" i "English" su isto */
export function langKey(code: string | undefined): string {
  const c = (code ?? "").toLowerCase().trim();
  const short = c.split(/[-_ ]/)[0];
  for (const x of [c, short]) {
    if (LANG_WORDS[x]) return LANG_WORDS[x];
    const k = Object.keys(LANG_ALIASES).find((a) => LANG_ALIASES[a].includes(x));
    // "Spanish (LA)", "Make English"… nisu kod jezika, pa se ne smiju skratiti
    if (k && (x === c || /^[a-z]{2,3}[-_]/.test(c))) return k;
  }
  return c;
}
export const langName = (code: string) => LANGS[code?.toLowerCase()] ?? LANGS[langKey(code)] ?? code;

const SUB_PREF_KEY = "lotus:subLang";
const getSubPref = () => (typeof window !== "undefined" ? localStorage.getItem(SUB_PREF_KEY) : null);
export const setSubPref = (lang: string | null) => localStorage.setItem(SUB_PREF_KEY, lang ? lang.toLowerCase() : "off");

/** Odaberi titl: zadnji jezik koji si koristio, zatim redoslijed iz Postavki; unutar jezika prvi je najbolji */
export function pickSubtitle<T extends Subtitle & { manual?: boolean }>(subs: T[], seriesLang?: string): T | null {
  if (!getSettings().subAuto) return null;
  const saved = seriesLang ?? getSubPref();
  if (saved === "off") return null;
  for (const lang of [...(saved ? [langKey(saved)] : []), ...getSettings().subLangs]) {
    const s = subs.find((x) => !x.manual && langKey(x.lang) === lang);
    if (s) return s;
  }
  return null;
}

/** Mjesto jezika u redoslijedu iz Postavki (99: nije u njemu) */
export function langPriority(l: string | undefined) {
  const i = getSettings().subLangs.indexOf(langKey(l));
  return i < 0 ? 99 : i;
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
