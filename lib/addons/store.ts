import "server-only";
import { promises as fs } from "fs";
import path from "path";
import type { InstalledAddon } from "./types";

// Addoni se spremaju lokalno u data/addons.json (ta mapa se NE šalje na GitHub).
const FILE = path.join(process.cwd(), "data", "addons.json");

// Ugrađeni addoni: Cinemeta (Stremiov službeni katalog i podaci) i OpenSubtitles (titlovi).
const DEFAULTS: InstalledAddon[] = [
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
      resources: ["catalog", "meta", "addon_catalog"],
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

export async function getAddons(): Promise<InstalledAddon[]> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as InstalledAddon[];
  } catch {
    return DEFAULTS;
  }
}

export async function getEnabledAddons() {
  return (await getAddons()).filter((a) => a.enabled);
}

export async function saveAddons(addons: InstalledAddon[]) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(addons, null, 2), "utf8");
}

/** Kratki ID za prikaz (ne otkriva cijeli URL s ključevima) */
export function addonKey(a: InstalledAddon) {
  return a.manifest.id + "@" + Buffer.from(a.manifestUrl).toString("base64url").slice(-10);
}
