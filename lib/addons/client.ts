import "server-only";
import type { InstalledAddon, Manifest, ManifestResource } from "./types";

const TIMEOUT_MS = 15_000;

/** "https://x.com/abc/manifest.json" → "https://x.com/abc" (podržava i stremio:// linkove) */
export function addonBase(manifestUrl: string): string {
  const url = normalizeManifestUrl(manifestUrl);
  return url.replace(/\/manifest\.json(\?.*)?$/, "");
}

export function normalizeManifestUrl(input: string): string {
  let url = input.trim();
  if (url.startsWith("stremio://")) url = "https://" + url.slice("stremio://".length);
  if (!/^https?:\/\//.test(url)) throw new Error("URL mora počinjati s http://, https:// ili stremio://");
  if (!/\/manifest\.json(\?.*)?$/.test(url)) url = url.replace(/\/+$/, "") + "/manifest.json";
  return url;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function fetchManifest(manifestUrl: string): Promise<Manifest> {
  const m = await getJson<Manifest>(normalizeManifestUrl(manifestUrl));
  if (!m?.id || !m?.name || !Array.isArray(m.resources)) throw new Error("Ovo nije ispravan Stremio manifest");
  return m;
}

/** Podržava li addon resurs (npr. "stream") za taj tip i ID? */
export function supports(addon: InstalledAddon, resource: string, type: string, id?: string): boolean {
  const m = addon.manifest;
  const r = m.resources.find((x) => (typeof x === "string" ? x : x.name) === resource);
  if (!r) return false;
  const obj: ManifestResource | undefined = typeof r === "string" ? undefined : r;
  const types = obj?.types ?? m.types;
  if (types && !types.includes(type)) return false;
  const prefixes = obj?.idPrefixes ?? m.idPrefixes;
  if (id && prefixes && prefixes.length > 0 && !prefixes.some((p) => id.startsWith(p))) return false;
  return true;
}

/** Poziv resursa: /{resource}/{type}/{id}[/{extra}].json */
export async function callResource<T>(
  addon: InstalledAddon,
  resource: string,
  type: string,
  id: string,
  extra?: Record<string, string>,
): Promise<T> {
  const parts = [addonBase(addon.manifestUrl), resource, type, encodeURIComponent(id)];
  const extraStr = extra
    ? Object.entries(extra)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join("&")
    : "";
  const url = parts.join("/") + (extraStr ? `/${extraStr}` : "") + ".json";
  return getJson<T>(url);
}

/** Izvrši poziv na sve odgovarajuće addone paralelno, greške ne ruše ostale */
export async function fanOut<R>(
  addons: InstalledAddon[],
  fn: (a: InstalledAddon) => Promise<R>,
): Promise<{ addon: InstalledAddon; value?: R; error?: string }[]> {
  const settled = await Promise.allSettled(addons.map(fn));
  return settled.map((s, i) => ({
    addon: addons[i],
    value: s.status === "fulfilled" ? s.value : undefined,
    error: s.status === "rejected" ? String((s.reason as Error)?.message ?? s.reason) : undefined,
  }));
}
