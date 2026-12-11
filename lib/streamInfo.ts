import type { Stream } from "./addons/types";
import { quality, type Quality } from "./streams";

/** Čisti podaci izvučeni iz teksta izvora (AIOStreams i slični addoni šalju emoji i zastave) */
export interface StreamInfo {
  quality: Quality;
  source?: string;
  codec?: string;
  hdr?: string;
  audio?: string;
  channels?: string;
  size?: string;
  duration?: string;
  group?: string;
  service?: string;
  cached: boolean;
  audioLangs: string[];
  subLangs: string[];
  filename?: string;
  raw: string;
}

const SERVICES: Record<string, string> = {
  RD: "Real-Debrid", TB: "TorBox", AD: "AllDebrid", PM: "Premiumize", DL: "Debrid-Link", ED: "EasyDebrid",
  OC: "Offcloud", PKP: "PikPak", EN: "Easynews", NZB: "Usenet", P2P: "Torrent", SB: "Seedbox",
};

const FLAG_LANG: Record<string, string> = {
  CN: "Kineski", TW: "Kineski", HK: "Kantonski", GB: "Engleski", US: "Engleski", HR: "Hrvatski", RS: "Srpski",
  BA: "Bosanski", SI: "Slovenski", KR: "Korejski", JP: "Japanski", DE: "Njemački", FR: "Francuski", ES: "Španjolski",
  MX: "Španjolski", IT: "Talijanski", PT: "Portugalski", BR: "Portugalski", RU: "Ruski", TR: "Turski", SA: "Arapski",
  PL: "Poljski", HU: "Mađarski", RO: "Rumunjski", VN: "Vijetnamski", TH: "Tajlandski", ID: "Indonezijski",
  MY: "Malajski", IN: "Hindski", NL: "Nizozemski", SE: "Švedski", GR: "Grčki", CZ: "Češki", UA: "Ukrajinski",
};

const WORD_LANG: [RegExp, string][] = [
  [/\b(chinese|mandarin|chi|zho)\b/i, "Kineski"], [/\bcantonese\b/i, "Kantonski"], [/\b(english|eng)\b/i, "Engleski"],
  [/\b(croatian|hrv)\b/i, "Hrvatski"], [/\b(korean|kor)\b/i, "Korejski"], [/\b(japanese|jpn)\b/i, "Japanski"],
];

function flags(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/([\u{1F1E6}-\u{1F1FF}])([\u{1F1E6}-\u{1F1FF}])/gu)) {
    const cc = String.fromCharCode(m[1].codePointAt(0)! - 0x1f1e6 + 65, m[2].codePointAt(0)! - 0x1f1e6 + 65);
    const l = FLAG_LANG[cc];
    if (l && !out.includes(l)) out.push(l);
  }
  for (const [re, l] of WORD_LANG) if (re.test(s) && !out.includes(l)) out.push(l);
  return out;
}

/** Tekst nakon oznake do sljedeće oznake ili kraja reda */
function after(text: string, marker: RegExp): string | null {
  const m = marker.exec(text);
  if (!m) return null;
  const rest = text.slice(m.index + m[0].length);
  const end = rest.search(/\n|📝|💬|🗣|🔊|📦|💾|⏱|🏷|🔍|🎥|🎞|📺/u);
  return end === -1 ? rest : rest.slice(0, end);
}

function prettyDuration(s: string): string | undefined {
  const m = /(?:(\d+)\s*h)?[:\s]*(?:(\d+)\s*m)?[:\s]*(?:(\d+)\s*s)?/i.exec(s.trim());
  if (!m || (!m[1] && !m[2])) return undefined;
  const mins = Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) + (Number(m[3] ?? 0) >= 30 ? 1 : 0);
  if (!mins) return undefined;
  return mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`;
}

export function streamInfo(s: Stream): StreamInfo {
  const raw = [s.name, s.title, s.description].filter(Boolean).join("\n");
  const all = `${raw}\n${s.behaviorHints?.filename ?? ""}`;

  const source =
    /\bremux\b/i.test(all) ? "REMUX" :
    /\b(blu-?ray|bdrip|brrip)\b/i.test(all) ? "BluRay" :
    /\bweb-?dl\b/i.test(all) ? "WEB-DL" :
    /\bweb-?rip\b/i.test(all) ? "WEBRip" :
    /\bhdtv\b/i.test(all) ? "HDTV" :
    /\bdvd(rip)?\b/i.test(all) ? "DVD" :
    /\bweb\b/i.test(all) ? "WEB" : undefined;

  const codec =
    /\b(hevc|x\.?265|h\.?265)\b/i.test(all) ? "HEVC" :
    /\bav1\b/i.test(all) ? "AV1" :
    /\b(avc|x\.?264|h\.?264)\b/i.test(all) ? "H.264" : undefined;

  const hdr =
    /\b(dv|dovi|dolby\s?vision)\b/i.test(all) ? "Dolby Vision" :
    /\bhdr10\+|hdr10plus\b/i.test(all) ? "HDR10+" :
    /\bhdr(10)?\b/i.test(all) ? "HDR" : undefined;

  const audio =
    /\batmos\b/i.test(all) ? "Atmos" :
    /\btrue-?hd\b/i.test(all) ? "TrueHD" :
    /\bdts[- ]?(hd|ma|x)\b/i.test(all) ? "DTS-HD" :
    /\bdts\b/i.test(all) ? "DTS" :
    /\b(ddp|dd\+|e-?ac-?3)/i.test(all) ? "Dolby Digital+" :
    /\b(ac-?3|dd)\b/i.test(all) ? "Dolby Digital" :
    /\bflac\b/i.test(all) ? "FLAC" :
    /\bopus\b/i.test(all) ? "Opus" :
    /\baac\b/i.test(all) ? "AAC" : undefined;

  const ch = /\b([1-7])\.([01])\b(?![.\d]*\s?(gb|mb))/i.exec(all);
  const channels = ch ? `${ch[1]}.${ch[2]}` : undefined;

  const sz = /(\d+(?:[.,]\d+)?)\s?(gb|gib|mb|mib|tb)\b/i.exec(all);
  const size = sz ? `${sz[1].replace(",", ".")} ${sz[2].toUpperCase().replace("I", "")}` : undefined;

  const durText = after(all, /⏱️?/u) ?? (/\b\d+h:?\d*m?|\b\d+m:\d+s\b/i.exec(all)?.[0] ?? null);
  const duration = durText ? prettyDuration(durText) : undefined;

  const groupText = after(all, /🏷️?/u);
  const group = groupText?.trim().split(/\s|\|/)[0] || undefined;

  const svc = /\[([A-Z]{2,4})\s?(\+|⚡|☁️?|⏳|⬇️?)?\]/u.exec(s.name ?? "") ?? /\[([A-Z]{2,4})\s?(\+|⚡|☁️?|⏳|⬇️?)?\]/u.exec(raw);
  let service = svc ? SERVICES[svc[1]] ?? svc[1] : undefined;
  if (!service && /\b(usenet|nzb)\b/i.test(all)) service = "Usenet";
  else if (!service && /\b(torbox|real-?debrid|alldebrid|premiumize|easynews)\b/i.test(all))
    service = /torbox/i.test(all) ? "TorBox" : /real/i.test(all) ? "Real-Debrid" : /alldebrid/i.test(all) ? "AllDebrid" : /premiumize/i.test(all) ? "Premiumize" : "Easynews";
  const cached = !!svc?.[2] && /\+|⚡/u.test(svc[2]) || /⚡|\bcached\b|\bready\b/i.test(raw);

  const audioPart = after(all, /🗣️?/u) ?? after(all, /🔊/u);
  const subPart = after(all, /📝|💬/u);
  const PRI = ["Hrvatski", "Srpski", "Bosanski", "Engleski"];
  const rank = (l: string) => (PRI.indexOf(l) + 1 || 99);
  const subLangs = (subPart ? flags(subPart) : []).sort((a, b) => rank(a) - rank(b));
  let audioLangs = audioPart ? flags(audioPart) : [];
  if (!audioPart && !subPart) audioLangs = flags(raw);

  return {
    quality: quality(s), source, codec, hdr, audio, channels, size, duration, group, service, cached,
    audioLangs, subLangs, filename: s.behaviorHints?.filename, raw,
  };
}
