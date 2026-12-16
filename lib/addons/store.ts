import type { InstalledAddon, Manifest, ManifestCatalog } from "./types";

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

// --- katalozi na početnoj ---

/** Ključ kataloga: "tip/id" */
export const catalogKey = (c: ManifestCatalog) => `${c.type}/${c.id}`;
const TYPE_LABEL: Record<string, string> = { series: "Serije", movie: "Filmovi", anime: "Anime", tv: "TV", channel: "Kanali" };
export const catalogLabel = (c: ManifestCatalog) => `${c.name ?? c.id} · ${TYPE_LABEL[c.type] ?? c.type}`;

/** Katalozi koji mogu na početnu (bez obaveznih dodatnih podataka) */
export const homeChoices = (m: Manifest) =>
  (m.catalogs ?? []).filter((c) => !c.extra?.some((e) => e.isRequired) && !c.extraRequired?.length);

/** Je li katalog odabran za početnu */
export const isOnHome = (a: InstalledAddon, c: ManifestCatalog) => !a.homeCatalogs || a.homeCatalogs.includes(catalogKey(c));

/** Najviše kataloga koji se sami uključe kod instalacije (ostale biraš u postavkama addona) */
const FIRST_ON_HOME = 8;

/** Novi addon; kod velikog addona na početnu idu samo prvi katalozi */
export function newAddon(manifestUrl: string, manifest: Manifest): InstalledAddon {
  const choices = homeChoices(manifest);
  return {
    manifestUrl, manifest, enabled: true, showCatalogs: choices.length > 0,
    homeCatalogs: choices.length > FIRST_ON_HOME ? choices.slice(0, FIRST_ON_HOME).map(catalogKey) : undefined,
  };
}

/** Uključi/isključi katalog na početnoj ("all" / "none" za sve) */
export function setHomeCatalog(a: InstalledAddon, key: string, on: boolean): InstalledAddon {
  const all = homeChoices(a.manifest).map(catalogKey);
  const cur = new Set(a.homeCatalogs ?? all);
  if (key === "all") all.forEach((k) => (on ? cur.add(k) : cur.delete(k)));
  else if (on) cur.add(key);
  else cur.delete(key);
  const next = all.filter((k) => cur.has(k));
  return { ...a, homeCatalogs: next.length === all.length ? undefined : next };
}
