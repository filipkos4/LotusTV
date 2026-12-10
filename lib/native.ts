"use client";

import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { Stream } from "./addons/types";
import { streamText } from "./streams";

// Nativni VLC player (VLCKit) u iOS aplikaciji: ios-app/plugins/lotus-vlc-player
export interface VlcSubtitleInput { url: string; lang: string; label: string }
export interface VlcPlayOptions {
  url: string;
  title: string;
  subtitle?: string;
  startTime?: number;
  subtitles?: VlcSubtitleInput[];
  selectedSubtitle?: number;
  nextLabel?: string;
}
interface VlcPlayerPlugin {
  play(options: VlcPlayOptions): Promise<void>;
  addListener(event: "progress", cb: (d: { time: number; duration: number }) => void): Promise<PluginListenerHandle>;
  addListener(event: "closed", cb: (d: { time: number; duration: number; ended: boolean }) => void): Promise<PluginListenerHandle>;
  addListener(event: "next", cb: () => void): Promise<PluginListenerHandle>;
  addListener(event: "subtitle", cb: (d: { lang: string }) => void): Promise<PluginListenerHandle>;
}

export const VlcPlayer = registerPlugin<VlcPlayerPlugin>("VlcPlayer");

export const hasNativePlayer = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("VlcPlayer");

/** Izvori koje iOS (AVPlayer) ne može pustiti, pa idu ravno u VLC player */
export function needsVlc(s: Stream): boolean {
  const t = `${streamText(s)} ${s.url ?? ""}`;
  return /\.(mkv|avi|wmv|flv|ts|m2ts)(\b|$|\?)|matroska|\b(dts|truehd|ac-?3|e-?ac-?3|ddp?5|xvid|divx)\b/i.test(t) || !!s.behaviorHints?.notWebReady;
}
