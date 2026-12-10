import type { InstalledAddon } from "./types";
import { addonKey } from "./store";

/** Podaci o addonu za prikaz u sučelju: bez punog URL-a (može sadržavati ključeve) */
export function toPublic(a: InstalledAddon) {
  const res = a.manifest.resources.map((r) => (typeof r === "string" ? r : r.name)).filter((r) => r !== "addon_catalog");
  return {
    key: addonKey(a),
    name: a.manifest.name,
    description: a.manifest.description ?? "",
    logo: a.manifest.logo,
    version: a.manifest.version,
    host: new URL(a.manifestUrl).host,
    enabled: a.enabled,
    showCatalogs: a.showCatalogs,
    resources: res,
    types: a.manifest.types,
    catalogCount: a.manifest.catalogs?.length ?? 0,
  };
}
export type PublicAddon = ReturnType<typeof toPublic>;
