"use client";

import { useEffect, useState } from "react";

// Sve postavke aplikacije na jednom mjestu (localStorage, samo na ovom uređaju).
export interface Settings {
  // Reprodukcija
  player: "vlc" | "auto" | "web";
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
  heroTrailer: boolean;
  haptics: boolean;
  hiddenRows: string[];
  // Nastavi gledati
  cwShow: boolean;
  cwWatchedAt: number; // % nakon kojeg je epizoda "pogledana"
  cwMax: number;
  cwShowNext: boolean;
  mdlTrack: boolean; // popis promjena za MyDramaList u Biblioteci
  mdlUser: string; // korisničko ime na MyDramaList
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
  accent: "#e11d48",
  descLang: "hr",
  heroAutoplay: true,
  heroTrailer: true,
  haptics: true,
  hiddenRows: [],
  cwShow: true,
  cwWatchedAt: 92,
  cwMax: 20,
  cwShowNext: true,
  mdlTrack: true,
  mdlUser: "",
};

const KEY = "lotus:settings";
const EVENT = "lotus:settings";

export function getSettings(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return DEFAULT_SETTINGS;
  }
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

/** Boje naglaska */
export const ACCENTS: { name: string; value: string; soft: string }[] = [
  { name: "Lotus", value: "#e11d48", soft: "#fb7185" },
  { name: "Crvena", value: "#dc2626", soft: "#f87171" },
  { name: "Narančasta", value: "#ea580c", soft: "#fb923c" },
  { name: "Zlatna", value: "#d97706", soft: "#fbbf24" },
  { name: "Smaragd", value: "#059669", soft: "#34d399" },
  { name: "Tirkizna", value: "#0891b2", soft: "#22d3ee" },
  { name: "Plava", value: "#2563eb", soft: "#60a5fa" },
  { name: "Ljubičasta", value: "#7c3aed", soft: "#a78bfa" },
  { name: "Ružičasta", value: "#db2777", soft: "#f472b6" },
];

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
