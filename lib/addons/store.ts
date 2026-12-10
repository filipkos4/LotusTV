import type { InstalledAddon } from "./types";

// Addoni se spremaju na uređaju (localStorage): na iPhoneu u aplikaciji, na računalu u pregledniku.
const KEY = "lotus:addons";

// Ugrađeni: Cinemeta (Stremiov službeni katalog i podaci) i OpenSubtitles (titlovi).
export const DEFAULT_ADDONS: InstalledAddon[] = [
  {
    manifestUrl: "https://v3-cinemeta.strem.io/manifest.json",
    enabled: true,
    showCatalogs: false,
    manifest: {
      id: "com.linvo.cinemeta",
      version: "3.0.0",
      name: "Cinemeta",
      description: "Podaci o filmovima i serijama (IMDb)",
      types: ["movie", "series"],
      idPrefixes: ["tt"],
      resources: ["catalog", "meta"],
      catalogs: [
        { type: "movie", id: "top", extra: [{ name: "search" }, { name: "genre" }, { name: "skip" }] },
        { type: "series", id: "top", extra: [{ name: "search" }, { name: "genre" }, { name: "skip" }] },
      ],
    },
  },
  {
    manifestUrl: "https://opensubtitles-v3.strem.io/manifest.json",
    enabled: true,
    showCatalogs: false,
    manifest: {
      id: "org.stremio.opensubtitlesv3",
      version: "1.0.0",
      name: "OpenSubtitles v3",
      description: "Titlovi s OpenSubtitles",
      types: ["movie", "series"],
      idPrefixes: ["tt"],
      resources: ["subtitles"],
      catalogs: [],
    },
  },
];

export function getAddons(): InstalledAddon[] {
  if (typeof window === "undefined") return DEFAULT_ADDONS;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as InstalledAddon[]) : DEFAULT_ADDONS;
  } catch {
    return DEFAULT_ADDONS;
  }
}

export const getEnabledAddons = () => getAddons().filter((a) => a.enabled);

export function saveAddons(addons: InstalledAddon[]) {
  localStorage.setItem(KEY, JSON.stringify(addons));
}

/** Kratki stabilni ID addona */
export function addonKey(a: InstalledAddon) {
  let h = 0;
  for (const c of a.manifestUrl) h = (h * 31 + c.charCodeAt(0)) | 0;
  return `${a.manifest.id}@${(h >>> 0).toString(36)}`;
}

export const addonHost = (a: InstalledAddon) => {
  try { return new URL(a.manifestUrl).host; } catch { return ""; }
};
