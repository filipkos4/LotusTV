import type { AddonResult, Stream, Subtitle } from "./addons/types";
import { langKey, langName, langPriority } from "./streams";

// Koji titl najbolje odgovara datoteci. Addoni šalju različite podatke: SubSense naziv datoteke,
// izdanje i izvor, SubMaker naziv i izvor u oznaci, neki samo adresu. Uspoređuje se ono što postoji.

export interface RankedSub extends Subtitle {
  /** "Engleski · SubSense" */
  label: string;
  /** "Odgovara datoteci · SubDL · Lotus.S01E01.1080p.WEB-DL-KiTAi" */
  detail: string;
  /** isto izdanje (cijeli naziv ili grupa) */
  match: boolean;
  /** druga epizoda, poruka o grešci ili prijevod na zahtjev: samo za ručni odabir */
  manual: boolean;
  /** odakle je, za pamćenje po seriji: "addon|izvor|grupa" */
  from: string;
}

const EXT = /\.(mkv|mp4|avi|webm|ts|m2ts|srt|vtt|ass|ssa|sub)$/i;
/** SubMaker među titlove stavlja i alate i prijevod na zahtjev */
const TOOL = /\/(error-subtitle|sub-toolbox|translate|learn)\//;

const norm = (s: string) => s.replace(EXT, "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ").trim();
const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

function medium(t: string) {
  if (/web[ ._-]?(dl|rip)?\b/i.test(t)) return "web";
  if (/blu[ ._-]?ray|\bbd(rip|remux)?\b|\bbrrip\b/i.test(t)) return "bluray";
  if (/\bhdtv\b|\btvrip\b/i.test(t)) return "tv";
  return /\bdvd(rip)?\b/i.test(t) ? "dvd" : null;
}
const service = (t: string) => t.match(/[ ._[(-](nf|amzn|viki|iqiyi?|wetv|youku|mgtv|bilibili|dsnp|hmax)[ ._\])-]/i)?.[1].toLowerCase().slice(0, 4) ?? null;
const resolution = (t: string) => t.match(/\b(2160|1080|720|480)p\b/i)?.[1] ?? null;

function group(t: string): string | null {
  // iza grupe zna stajati jezik: "…-KiTAi.en.srt", "…-KiTAi[eng]"
  const s = t.trim().replace(EXT, "").replace(/([ ._]+(hi|sdh|cc|forced|[a-z]{2,3}|english|croatian)|\[[^\]]*\])+$/i, "");
  const g = s.match(/[^\s]-([a-z0-9]{2,})$/i)?.[1] ?? t.match(/^\[([^\]]{2,})\]/)?.[1];
  return g && !/^(dl|rip|ray|\d+p?)$/i.test(g) ? g.toLowerCase() : null;
}

/** Epizode iz naziva ("S01E05", "S01E05-06", "EP05"); `loose` samo za prave nazive, ne za id-eve */
function episodes(t: string, loose: boolean): [number, number] | null {
  const m = t.match(/s\d{1,2}[ ._-]*e(\d{1,3})(?!\d)(?:[ ._]?-[ ._]?e?(\d{1,3})(?![\dp]))?/i)
    ?? (loose ? t.match(/(?:^|[ ._[(-])(?:ep?|episode)[ ._]?(\d{1,3})(?!\d)()/i) : null);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2] || m[1]);
  return [a, Math.max(a, b)];
}

/** Naziv datoteke koju puštaš: iz addona, inače redak opisa koji izgleda kao naziv datoteke */
function fileName(s: Stream): string | null {
  if (s.behaviorHints?.filename) return s.behaviorHints.filename;
  return [s.title, s.description, s.name].join("\n").split("\n").find((l) => /\.(mkv|mp4)\b/i.test(l) || /[ .]s\d{1,2}(e\d+)?[ .].*\d{3,4}p/i.test(l))?.trim() ?? null;
}

/** Nazivi pod kojima je titl objavljen */
function namesOf(s: Subtitle) {
  const parts = (s.label ?? "").split(/ [·•|] /).map((x) => x.trim());
  const list = [s.fileName, s.releaseName, ...(Array.isArray(s.releases) ? s.releases : []), ...parts, s.title, s.name];
  return [...new Set(list.filter((x): x is string => typeof x === "string" && x.length > 5 && /[ ._-]/.test(x)))];
}

function providerOf(s: Subtitle): string | null {
  if (typeof s.source === "string" && s.source) return s.source;
  // SubMaker: "naziv • izvor"
  const p = (s.label ?? "").split(" • ");
  return p.length > 1 ? p[p.length - 1].trim() : null;
}

function rate(s: Subtitle, file: string | null, ep: number | null) {
  const names = namesOf(s);
  const ids = [s.id ?? "", decode(s.url.split("?")[0].split("/").pop() ?? "")];
  const eps = [...names.map((n) => episodes(n, true)), ...ids.map((n) => episodes(n, false))].filter((x) => x !== null);
  const wanted = [ep, file ? episodes(file, true)?.[0] ?? null : null].filter((x): x is number => x !== null);
  const wrong = eps.length > 0 && wanted.length > 0 && !eps.some(([a, b]) => wanted.some((w) => w >= a && w <= b));
  let points = 0, match = false;
  let best: string | null = names[0] ?? null;
  if (file) {
    const g = group(file), w = medium(file), sv = service(file), r = resolution(file);
    points = -Infinity;
    for (const n of names.length ? names : [""]) {
      const same = norm(n) !== "" && norm(n) === norm(file);
      const sameGroup = g !== null && group(n) === g;
      const m = medium(n), v = service(n);
      const p = (same ? 100 : 0) + (sameGroup ? 50 : 0)
        + (m && w ? (m === w ? 20 : -20) : 0) + (v && v === sv ? 10 : 0) + (r && resolution(n) === r ? 3 : 0);
      if (p > points) { points = p; match = same || (sameGroup && !(m && w && m !== w)); best = n || null; }
    }
  }
  const text = `${s.label ?? ""} ${names.join(" ")}`;
  if (/\bforced\b|signs?[ ._&-]+songs?/i.test(text)) { points -= 60; match = false; }
  if (/\b(hi|sdh)\b/i.test(text)) points -= 2;
  return { points, match: match && !wrong, wrong, name: best };
}

/** Isti izvor kao zadnji put za ovu seriju: addon, pa izvor unutar njega, pa grupa. Tvoj odabir je jači od podudaranja naziva. */
function familiar(from: string, saved?: string) {
  if (!saved) return 0;
  const a = from.split("|"), b = saved.split("|");
  if (a[0] !== b[0]) return 0;
  return 200 + (a[1] === b[1] ? 200 : 0) + (a[2] && a[2] === b[2] ? 50 : 0);
}

/** Najviše titlova po jeziku: jezici iz Postavki, ostali */
const MAX = [12, 4];

/**
 * Titlovi poredani po jeziku (redoslijed iz Postavki), a unutar jezika od najboljeg.
 * `saved`: izvor titla koji si zadnji put odabrao za ovu seriju.
 */
export function rankSubtitles(groups: AddonResult<Subtitle>[], stream: Stream, videoId: string, saved?: string): RankedSub[] {
  const file = fileName(stream);
  const n = Number(videoId.split(":").length > 2 ? videoId.split(":").pop() : NaN);
  const ep = Number.isFinite(n) ? n : null;
  const seen = new Set<string>();
  const all = [{ addon: "Izvor", items: stream.subtitles ?? [] }, ...groups]
    .flatMap((g) => g.items.map((s) => ({ s, addon: g.addon })))
    .filter(({ s }) => typeof s?.url === "string" && s.url !== "" && !seen.has(s.url) && seen.add(s.url))
    .map(({ s, addon }) => {
      const r = rate(s, file, ep), provider = providerOf(s);
      const manual = r.wrong || TOOL.test(s.url);
      const from = [addon, provider ?? "", (r.name && group(r.name)) ?? ""].join("|");
      return { s, addon, provider, r, manual, from, points: r.points + familiar(from, saved) - (manual ? 1000 : 0) };
    })
    // redoslijed addona ostaje kad su jednako dobri (sort je stabilan)
    .sort((a, b) => langPriority(a.s.lang) - langPriority(b.s.lang) || langName(a.s.lang).localeCompare(langName(b.s.lang)) || b.points - a.points);

  const count: Record<string, number> = {}, used: Record<string, number> = {};
  return all.flatMap(({ s, addon, provider, r, manual, from }) => {
    const k = langKey(s.lang);
    count[k] = (count[k] ?? 0) + 1;
    if (count[k] > MAX[langPriority(s.lang) < 99 ? 0 : 1]) return [];
    const detail = [r.match ? "Odgovara datoteci" : r.wrong ? "Druga epizoda" : null, provider, r.name].filter(Boolean).join(" · ");
    const base = `${langName(s.lang)} · ${addon}`;
    // bez podataka o izdanju titlove razlikuje samo broj
    const key = `${base}|${detail}`;
    used[key] = (used[key] ?? 0) + 1;
    return [{ url: s.url, lang: s.lang, label: used[key] > 1 ? `${base} ${used[key]}` : base, detail, match: r.match, manual, from }];
  });
}
