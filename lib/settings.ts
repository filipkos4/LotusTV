"use client";

import { useEffect, useState } from "react";
import { readCached } from "./storeCache";

// Sve postavke aplikacije na jednom mjestu (localStorage, samo na ovom uređaju).
export interface Settings {
  // Reprodukcija
  player: "vlc" | "infuse" | "auto" | "web";
  resume: "auto" | "start";
  autoplayNext: boolean;
  nextCountdown: number; // s
  /** prijeđi na sljedeću već na odjavnoj špici (kad je njen početak poznat) */
  outroAutoNext: boolean;
  seekStep: number; // s
  speed: number;
  videoFit: "fit" | "fill";
  networkCache: number; // ms (VLC)
  autoPickSource: boolean;
  preferredQuality: "4K" | "1080p" | "720p";
  hideUnplayable: boolean;
  introAutoSkip: boolean;
  introDefault: number; // s, koliko preskočiti kad uvod još nije zapamćen
  // Obavijesti
  notifyNew: boolean;
  notifyHour: number;
  // Titlovi
  subAuto: boolean;
  subLangs: string[]; // redoslijed jezika
  subSize: number; // %
  subColor: string; // #rrggbb
  subBg: number; // 0–100 % prozirnosti pozadine
  subBold: boolean;
  subOutline: boolean;
  // Zvuk
  audioLang: "zh" | "yue" | "en" | "any";
  // Izgled
  accent: string;
  descLang: "hr" | "en";
  heroAutoplay: boolean;
  haptics: boolean;
  hiddenRows: string[];
  // Nastavi gledati
  cwShow: boolean;
  cwWatchedAt: number; // % nakon kojeg je epizoda "pogledana"
  cwMax: number;
  cwShowNext: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  player: "vlc",
  resume: "auto",
  autoplayNext: true,
  nextCountdown: 10,
  outroAutoNext: true,
  seekStep: 10,
  speed: 1,
  videoFit: "fit",
  networkCache: 3000,
  autoPickSource: false,
  preferredQuality: "1080p",
  hideUnplayable: false,
  introAutoSkip: true,
  introDefault: 90,
  notifyNew: true,
  notifyHour: 18,
  subAuto: true,
  subLangs: ["hrv", "bos", "srp", "eng"],
  subSize: 100,
  subColor: "#ffffff",
  subBg: 0,
  subBold: false,
  subOutline: true,
  audioLang: "zh",
  accent: "#d4472f",
  descLang: "hr",
  heroAutoplay: true,
  haptics: true,
  hiddenRows: [],
  cwShow: true,
  cwWatchedAt: 92,
  cwMax: 20,
  cwShowNext: true,
};

const KEY = "lotus:settings";
const EVENT = "lotus:settings";

/** Mac aplikacija: nema VLC playera, pa se umjesto njega koristi Infuse */
export const isMacApp = () => typeof window !== "undefined" && !!(window as unknown as { __lotusMac?: boolean }).__lotusMac;

export function getSettings(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  const s = { ...DEFAULT_SETTINGS, ...readCached<Partial<Settings>>(KEY, () => ({})) };
  const player = isMacApp() && s.player !== "web" ? "infuse" : s.player;
  return { ...s, player, accent: normAccent(s.accent) };
}

export function setSettings(patch: Partial<Settings>) {
  const next = { ...getSettings(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
  return next;
}

export function resetSettings() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

/** React hook: trenutne postavke, osvježava se kad se bilo što promijeni */
export function useSettings(): [Settings, (p: Partial<Settings>) => void] {
  const [s, setS] = useState<Settings>(DEFAULT_SETTINGS);
  useEffect(() => {
    const load = () => setS(getSettings());
    load();
    window.addEventListener(EVENT, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, []);
  return [s, (p) => setS(setSettings(p))];
}

/** Boje naglaska (tradicionalne kineske boje) */
export const ACCENTS: { name: string; value: string; soft: string }[] = [
  { name: "Cinober", value: "#d4472f", soft: "#f0876d" },
  { name: "Lotos", value: "#d9467a", soft: "#f08fb0" },
  { name: "Zlato", value: "#c8933a", soft: "#e6c27a" },
  { name: "Žad", value: "#2f9b78", soft: "#6fcfa9" },
  { name: "Tirkiz", value: "#1690a3", soft: "#62cfdd" },
  { name: "Tinta", value: "#4b5fc4", soft: "#8d9df0" },
  { name: "Šljiva", value: "#8e44ad", soft: "#c08ad8" },
];

/** Stare boje naglaska → najbliža nova */
const OLD_ACCENTS: Record<string, string> = {
  "#e11d48": "#d4472f", "#dc2626": "#d4472f", "#ea580c": "#d4472f", "#d97706": "#c8933a",
  "#059669": "#2f9b78", "#0891b2": "#1690a3", "#2563eb": "#4b5fc4", "#7c3aed": "#8e44ad", "#db2777": "#d9467a",
};
function normAccent(v: string): string {
  const x = (v || "").toLowerCase();
  if (ACCENTS.some((a) => a.value === x)) return x;
  return OLD_ACCENTS[x] ?? ACCENTS[0].value;
}

export const SUB_COLORS = [
  { name: "Bijela", value: "#ffffff" },
  { name: "Žuta", value: "#ffe14d" },
  { name: "Svijetloplava", value: "#8be9fd" },
  { name: "Zelena", value: "#9cff8a" },
  { name: "Ružičasta", value: "#ffb3d1" },
];

/** Jezici koje je moguće staviti u redoslijed titlova (ISO 639-2 kao OpenSubtitles) */
export const SUB_LANG_CHOICES = ["hrv", "bos", "srp", "slv", "eng", "chi", "ger", "ita", "spa", "fre", "kor", "jpn", "rus", "tur"];

/** Svi kodovi koji znače isti jezik (OpenSubtitles miješa 2- i 3-slovne) */
export const LANG_ALIASES: Record<string, string[]> = {
  hrv: ["hrv", "hr"], bos: ["bos", "bs"], srp: ["srp", "scc", "sr"], slv: ["slv", "sl"], eng: ["eng", "en"],
  chi: ["chi", "zho", "zh", "ze"], ger: ["ger", "deu", "de"], ita: ["ita", "it"], spa: ["spa", "es"],
  fre: ["fre", "fra", "fr"], kor: ["kor", "ko"], jpn: ["jpn", "ja"], rus: ["rus", "ru"], tur: ["tur", "tr"],
};
