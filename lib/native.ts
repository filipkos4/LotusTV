"use client";

import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { Stream } from "./addons/types";
import { streamText } from "./streams";
import { LANG_ALIASES, type Settings } from "./settings";

// Nativni VLC player (VLCKit) u iOS aplikaciji: ios-app/plugins/lotus-vlc-player
interface VlcSubtitleInput { url: string; lang: string; label: string; detail?: string }
interface VlcPlayOptions {
  url: string;
  title: string;
  subtitle?: string;
  startTime?: number;
  subtitles?: VlcSubtitleInput[];
  selectedSubtitle?: number;
  nextLabel?: string;
  prefs?: VlcPrefs;
  series?: { introStart?: number; introEnd?: number; subDelayMs?: number; audioName?: string; outroFromEnd?: number };
  /** slika za zaključani ekran i Kontrolni centar */
  artwork?: string;
  /** MP4/HLS: VLC nudi gumb za sliku u slici (prebacuje na sistemski player) */
  systemCompatible?: boolean;
  /** epizode sezone za popis unutar playera */
  episodes?: { id: string; label: string; title: string; still?: string; watched?: boolean }[];
  currentEpisode?: string;
  /** ekran na pauzi: opis epizode, podaci i glavni glumci */
  pause?: { overview?: string; meta: string; cast: { name: string; role: string; photo?: string }[] };
}
/** Postavke za VLC player (iz Postavki aplikacije) */
interface VlcPrefs {
  seekStep: number;
  speed: number;
  autoplayNext: boolean;
  nextCountdown: number;
  videoFit: "fit" | "fill";
  networkCache: number;
  audioLang: string;
  subLang: string; // VLC --sub-language (ugrađeni titlovi)
  subSize: number;
  subColor: number; // 0xRRGGBB
  subBg: number; // 0–255
  subBold: boolean;
  subOutline: boolean;
  introAutoSkip: boolean;
  introDefault: number;
  outroAutoNext: boolean;
}
interface VlcPlayerPlugin {
  play(options: VlcPlayOptions): Promise<void>;
  /** mali nativni indikator ("Pokrećem…"); bez teksta se skriva */
  hud(options: { text?: string; spinner?: boolean }): Promise<void>;
  addListener(event: "progress", cb: (d: { time: number; duration: number }) => void): Promise<PluginListenerHandle>;
  addListener(event: "closed", cb: (d: { time: number; duration: number; ended: boolean }) => void): Promise<PluginListenerHandle>;
  addListener(event: "next", cb: () => void): Promise<PluginListenerHandle>;
  /** odabrana druga epizoda u popisu unutar playera */
  addListener(event: "episode", cb: (d: { videoId: string }) => void): Promise<PluginListenerHandle>;
  /** index: mjesto u poslanom popisu titlova */
  addListener(event: "subtitle", cb: (d: { lang: string; index?: number }) => void): Promise<PluginListenerHandle>;
  /** pamćenje po seriji: pomak titla, zvuk, uvod */
  addListener(event: "series", cb: (d: { subDelayMs?: number; audioName?: string; introStart?: number; introEnd?: number; outroFromEnd?: number }) => void): Promise<PluginListenerHandle>;
}

export const VlcPlayer = registerPlugin<VlcPlayerPlugin>("VlcPlayer");

/**
 * Je li nativni player otvoren. Dok gledaš, pozadinski poslovi (sinkronizacija, Simkl)
 * miruju i pošalju se odjednom kad zatvoriš player: manje paljenja mreže, manje baterije.
 */
let playerOpen = false;
export const isPlayerOpen = () => playerOpen;
export function setPlayerOpen(open: boolean) {
  if (playerOpen === open) return;
  playerOpen = open;
  window.dispatchEvent(new Event(open ? "lotus:player-open" : "lotus:player-closed"));
}

/** Nativni indikator iznad svih ekrana (dok se traži izvor za "Pusti") */
export const showHud = (text: string | null, spinner = true) =>
  hasNativePlayer() ? VlcPlayer.hud(text ? { text, spinner } : {}).catch(() => {}) : Promise.resolve();

/** Kratka poruka bez kotačića (nestane sama) */
export function flashHud(text: string, ms = 2500) {
  void showHud(text, false);
  setTimeout(() => void showHud(null), ms);
}

export const hasNativePlayer = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("VlcPlayer");

/** Izvori koje iOS (AVPlayer) ne može pustiti, pa idu ravno u VLC player */
export function needsVlc(s: Stream): boolean {
  const t = `${streamText(s)} ${s.url ?? ""}`;
  return /\.(mkv|avi|wmv|flv|ts|m2ts)(\b|$|\?)|matroska|\b(dts|truehd|ac-?3|e-?ac-?3|ddp?5|xvid|divx)\b/i.test(t) || !!s.behaviorHints?.notWebReady;
}

/** Upozorenje kad bi izvor išao u ugrađeni (sustavni) player, a on ga vjerojatno ne može pustiti */
export function playerWarning(s: Stream): string | null {
  if (s.behaviorHints?.proxyHeaders?.request) return "Traži posebna zaglavlja: pusti ga u VLC playeru";
  return needsVlc(s) ? "Ugrađeni player ovo možda neće pustiti (MKV ili DTS/AC3 zvuk): koristi VLC player" : null;
}

const AUDIO_CODES: Record<string, string> = { zh: "chi,zho,zh,cmn,mandarin", yue: "yue,can,cantonese", en: "eng,en", any: "" };

export function vlcPrefs(s: Settings): VlcPrefs {
  return {
    seekStep: s.seekStep,
    speed: s.speed,
    autoplayNext: s.autoplayNext,
    nextCountdown: s.nextCountdown,
    videoFit: s.videoFit,
    networkCache: s.networkCache,
    audioLang: AUDIO_CODES[s.audioLang] ?? "",
    subLang: s.subAuto ? s.subLangs.flatMap((l) => LANG_ALIASES[l] ?? [l]).join(",") : "",
    subSize: s.subSize,
    subColor: parseInt(s.subColor.replace("#", ""), 16) || 0xffffff,
    subBg: Math.round((s.subBg / 100) * 255),
    subBold: s.subBold,
    subOutline: s.subOutline,
    introAutoSkip: s.introAutoSkip,
    introDefault: s.introDefault,
    outroAutoNext: s.outroAutoNext,
  };
}
