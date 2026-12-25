"use client";

import type { Stream } from "./addons/types";
import { getStreams, getSubtitles } from "./addons/api";
import { hasNativePlayer, needsVlc, setPlayerOpen, showHud, VlcPlayer, vlcPrefs } from "./native";
import { resolveWatch, type WatchInfo } from "./resolve";
import { pickBest, pickSubtitle, quality, setSubPref, sortStreams } from "./streams";
import { rankSubtitles, type RankedSub } from "./subtitleRank";
import { forgetIntro, getSeriesPrefs, setSeriesPrefs } from "./seriesPrefs";
import { getSettings, isMacApp } from "./settings";
import { continueWatching, isWatched, readProgress, saveProgress } from "./progress";
import { nearEnd, prepareEpisode } from "./prefetch";
import { infuseLink, type InfuseItem } from "./infuse";

// Pokretanje epizode u VLC-u ili Infuseu: sa stranice izvora i izravno s gumba "Pusti"
// (serija, početna, biblioteka), bez otvaranja stranice izvora.

export type PlayCtx = WatchInfo & { type: string; metaId: string; videoId: string };

/** Odakle krenuti: zadnja pozicija (ako je uključeno i epizoda nije pogledana) */
export function resumeTime(videoId: string) {
  if (getSettings().resume !== "auto") return 0;
  const e = readProgress()[videoId];
  if (!e || !e.duration || e.time / e.duration > getSettings().cwWatchedAt / 100) return 0;
  return e.time;
}

/** Ide li izvor u VLC ili Infuse (Postavke → Reprodukcija → Player) */
export function goesNative(stream: Stream) {
  if (!hasNativePlayer()) return false;
  const mode = getSettings().player;
  return mode === "vlc" || mode === "infuse" || (mode === "auto" && needsVlc(stream));
}
export const usesInfuse = () => hasNativePlayer() && (isMacApp() || getSettings().player === "infuse");

const within = <T,>(p: Promise<T>, ms: number, fallback: T) =>
  Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

/** Titlovi iz addona i samog izvora, najbolji za ovu datoteku prvi */
export async function subtitlesFor(type: string, metaId: string, videoId: string, stream: Stream): Promise<RankedSub[]> {
  const extra: Record<string, string> = {};
  const bh = stream.behaviorHints;
  if (bh?.filename) extra.filename = bh.filename;
  if (bh?.videoSize) extra.videoSize = String(bh.videoSize);
  const groups = await getSubtitles(type, videoId, extra).catch(() => []);
  return rankSubtitles(groups, stream, videoId, getSeriesPrefs(metaId).subFrom);
}

/** Odabrani titl: zapamti jezik i izvor, pa ga dobije i sljedeća epizoda */
export function rememberSubtitle(metaId: string | undefined, sub: RankedSub | null) {
  setSubPref(sub ? sub.lang : null);
  if (metaId) setSeriesPrefs(metaId, sub ? { subLang: sub.lang.toLowerCase(), subFrom: sub.from } : { subLang: "off" });
}

async function bestStream(type: string, metaId: string, videoId: string) {
  const groups = await getStreams(type, videoId).catch(() => []);
  const entries = sortStreams(groups.flatMap((g) => g.items.map((stream) => ({ stream, addon: g.addon }))));
  return pickBest(entries, getSeriesPrefs(metaId), getSettings().preferredQuality);
}

const durationOf = (videoId: string, fallback?: number) => readProgress()[videoId]?.duration || fallback || 0;

/** Pusti odabrani izvor u VLC-u ili Infuseu */
export async function launchStream(c: PlayCtx, stream: Stream) {
  if (!stream.url) return;
  if (usesInfuse()) return launchInfuse(c, stream);
  const labeled = await subtitlesFor(c.type, c.metaId, c.videoId, stream);
  const sp = getSeriesPrefs(c.metaId);
  const pick = pickSubtitle(labeled, sp.subLang);
  const all = readProgress();
  session = c;
  sessionSubs = labeled;
  nextPrepared = false;
  setPlayerOpen(true);
  try {
    await VlcPlayer.play({
      url: stream.url,
      title: c.name,
      subtitle: [c.label, c.episodeTitle].filter(Boolean).join(" · "),
      startTime: resumeTime(c.videoId),
      subtitles: labeled.map(({ url, lang, label, detail }) => ({ url, lang, label, detail })),
      selectedSubtitle: pick ? labeled.indexOf(pick) : undefined,
      nextLabel: c.next?.label,
      prefs: vlcPrefs(getSettings()),
      series: { introStart: sp.introStart, introEnd: sp.introEnd, subDelayMs: sp.subDelayMs, audioName: sp.audioName, outroFromEnd: sp.outroFromEnd },
      artwork: c.backdrop ?? c.seriesPoster,
      systemCompatible: !needsVlc(stream),
      episodes: c.episodes?.map((x) => {
        const pr = all[x.videoId];
        return { id: x.videoId, label: x.label, title: x.title, still: x.still, watched: pr ? isWatched(pr) : false };
      }),
      currentEpisode: c.videoId,
      pause: c.pause,
    });
  } catch (err) {
    setPlayerOpen(false);
    throw err;
  }
}

/** Infuse: trenutna i do dvije sljedeće epizode kao popis, svaka s najboljim izvorom i titlom */
async function launchInfuse(c: PlayCtx, stream: Stream) {
  const sp = getSeriesPrefs(c.metaId);
  const eps = c.episodes ?? [];
  const i = eps.findIndex((e) => e.videoId === c.videoId);
  const upcoming: { videoId: string; label: string; title?: string; still?: string; next?: { videoId: string; label: string } }[] = [];
  if (i >= 0) {
    for (const [k, e] of eps.slice(i + 1, i + 3).entries()) {
      const n = eps[i + 2 + k];
      upcoming.push({ ...e, next: n ? { videoId: n.videoId, label: n.label } : undefined });
    }
  }
  if (!upcoming.length && c.next) upcoming.push({ ...c.next });

  const base = { metaId: c.metaId, type: c.type, name: c.name, seriesPoster: c.seriesPoster };
  const [labeled, ...more] = await Promise.all([
    subtitlesFor(c.type, c.metaId, c.videoId, stream),
    ...upcoming.map(async (u) => {
      const best = await within(bestStream(c.type, c.metaId, u.videoId), 6000, null);
      if (!best?.stream.url) return null;
      const subs = await within(subtitlesFor(c.type, c.metaId, u.videoId, best.stream), 4000, []);
      return { stream: best.stream, subs };
    }),
  ]);
  const items: InfuseItem[] = [{
    url: stream.url!, sub: pickSubtitle(labeled, sp.subLang)?.url, position: resumeTime(c.videoId), filename: stream.behaviorHints?.filename,
    entry: { ...base, videoId: c.videoId, poster: c.backdrop, label: c.label, episodeTitle: c.episodeTitle, next: c.next, duration: durationOf(c.videoId, c.runtime) },
  }];
  // sljedeće epizode redom, do prve za koju nema izvora
  for (const [k, u] of upcoming.entries()) {
    const m = more[k];
    if (!m) break;
    items.push({
      url: m.stream.url!, sub: pickSubtitle(m.subs, sp.subLang)?.url, filename: m.stream.behaviorHints?.filename,
      entry: { ...base, videoId: u.videoId, poster: u.still ?? c.backdrop, label: u.label, episodeTitle: u.title && !/^Epizoda \d+$/.test(u.title) ? u.title : undefined, next: u.next, duration: durationOf(u.videoId, c.runtime) },
    });
  }
  window.location.href = infuseLink(items);
}

// --- događaji iz VLC playera (vrijede i kad je pokrenut izravno, bez stranice izvora) ---

let session: PlayCtx | null = null;
let sessionSubs: RankedSub[] = [];
let nextPrepared = false;

function onProgress(time: number, duration: number) {
  const c = session;
  if (!c) return;
  saveProgress({
    videoId: c.videoId, metaId: c.metaId, type: c.type, name: c.name, poster: c.backdrop, seriesPoster: c.seriesPoster,
    label: c.label, episodeTitle: c.episodeTitle, next: c.next, time, duration, updatedAt: Date.now(),
  });
  if (c.next && !nextPrepared && nearEnd(time, duration)) {
    nextPrepared = true;
    void prepareEpisode(c.type, c.metaId, c.next.videoId);
  }
}

let busy = false;

/**
 * Pronađi najbolji izvor i pusti epizodu odmah. false: ne ide u VLC/Infuse ili nema izvora
 * (tada se otvara stranica izvora).
 */
async function playEpisode(type: string, metaId: string, videoId: string): Promise<boolean> {
  if (busy) return true;
  busy = true;
  void showHud("Pokrećem…");
  try {
    const [info, best] = await Promise.all([resolveWatch(type, metaId, videoId).catch(() => null), bestStream(type, metaId, videoId)]);
    if (!best) {
      // kratko javi zašto se otvara popis izvora
      await showHud("Nema izvora · otvaram popis", false);
      await new Promise((r) => setTimeout(r, 1200));
      return false;
    }
    if (!goesNative(best.stream)) return false;
    setSeriesPrefs(metaId, { addon: best.addon, quality: quality(best.stream), bingeGroup: best.stream.behaviorHints?.bingeGroup });
    await showHud(null);
    await launchStream({ name: "LotusTV", backHref: "/", ...info, type, metaId, videoId }, best.stream);
    window.dispatchEvent(new CustomEvent("lotus:episode", { detail: { metaId, videoId } }));
    return true;
  } catch {
    return false;
  } finally {
    busy = false;
    void showHud(null);
  }
}

let warmed = false;
/**
 * Jednom po pokretanju, kad se početna prikaže: pripremi prve dvije serije iz "Nastavi gledati"
 * (podaci epizode, izvori, titlovi), pa "Pusti" kreće skoro odmah. Samo nekoliko malih zahtjeva.
 */
export function warmUp() {
  if (warmed || !hasNativePlayer() || getSettings().player === "web") return;
  warmed = true;
  setTimeout(() => {
    for (const e of continueWatching().slice(0, 2)) void prepareEpisode(e.type, e.metaId, e.videoId);
  }, 3000);
}

/** Gumbi "Pusti" (adrese /watch/…&auto=1): izravno u player, inače stranica izvora */
export function openOrPlay(href: string, go: (href: string) => void) {
  const u = new URL(href, location.href);
  const [type, id, v] = ["type", "id", "v"].map((k) => u.searchParams.get(k));
  const direct = hasNativePlayer() && getSettings().player !== "web" && u.pathname.startsWith("/watch") && u.searchParams.get("auto") === "1";
  if (!direct || !type || !id || !v) return go(href);
  void playEpisode(type, id, v).then((ok) => { if (!ok) go(href); });
}

let installed = false;
/** Jednom pri pokretanju: napredak, sljedeća epizoda, odabir epizode, titlovi i postavke serije */
export function installPlayerEvents(go: (href: string) => void) {
  if (installed || !hasNativePlayer()) return;
  installed = true;
  const play = (videoId: string) => {
    const c = session;
    if (!c) return;
    void playEpisode(c.type, c.metaId, videoId).then((ok) => {
      if (!ok) go(`/watch/?type=${encodeURIComponent(c.type)}&id=${encodeURIComponent(c.metaId)}&v=${encodeURIComponent(videoId)}&auto=1`);
    });
  };
  void VlcPlayer.addListener("progress", (d) => onProgress(d.time, d.duration));
  void VlcPlayer.addListener("closed", (d) => { if (d.duration > 0) onProgress(d.time, d.duration); setPlayerOpen(false); });
  void VlcPlayer.addListener("next", () => { if (session?.next) play(session.next.videoId); });
  void VlcPlayer.addListener("episode", (d) => play(d.videoId));
  void VlcPlayer.addListener("subtitle", (d) => {
    rememberSubtitle(session?.metaId, d.lang === "off" ? null : sessionSubs[d.index ?? -1] ?? null);
  });
  void VlcPlayer.addListener("series", (d) => {
    if (!session) return;
    if (d.introEnd === -1) forgetIntro(session.metaId);
    else setSeriesPrefs(session.metaId, d);
  });
}
