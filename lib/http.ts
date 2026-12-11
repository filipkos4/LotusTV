// Mrežni sloj: radi u pregledniku i u iOS aplikaciji (tamo Capacitor šalje zahtjeve nativno, bez CORS ograničenja).
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { idbGet, idbPrune, idbSet } from "./idb";

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("Isteklo vrijeme")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export async function getJson<T>(url: string, headers: Record<string, string> = {}, timeout = 15_000): Promise<T> {
  const res = await withTimeout(fetch(url, { headers: { Accept: "application/json", ...headers } }), timeout);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function getBytes(url: string, timeout = 20_000): Promise<Uint8Array> {
  // U iOS aplikaciji: sirovi bajtovi (base64), da kodiranje titlova (npr. windows-1250) ostane netaknuto
  if (Capacitor.isNativePlatform()) {
    const r = await withTimeout(CapacitorHttp.get({ url, responseType: "arraybuffer" }), timeout);
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
    if (typeof r.data === "string") return Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
    return new TextEncoder().encode(JSON.stringify(r.data));
  }
  const res = await withTimeout(fetch(url), timeout);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  try {
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return new TextEncoder().encode(await res.text());
  }
}

/** Jednostavna predmemorija u memoriji (traje dok je aplikacija otvorena) */
const cache = new Map<string, { at: number; value: Promise<unknown> }>();
/** Isprazni predmemoriju (povuci za osvježavanje) */
export function clearCache() {
  cache.clear();
  forcedAt = Date.now();
}

/** Nakon "povuci za osvježavanje" spremljeni podaci služe samo ako mreža ne radi */
let forcedAt = 0;
let pruned = false;
const MAX_AGE = 14 * 864e5;

/**
 * Kao `cached`, ali odgovor se sprema i na uređaj (IndexedDB):
 * - svjež zapis: odmah, bez mreže
 * - stari zapis: odmah se prikaže stari, a u pozadini se dohvati novi (za idući put)
 * - nema mreže: koristi se zadnji spremljeni odgovor
 */
export function persistCached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  if (!pruned) { pruned = true; setTimeout(() => idbPrune(MAX_AGE), 5000); }

  const fetchAndStore = () =>
    fn().then((v) => {
      idbSet(key, { at: Date.now(), v });
      return v;
    });

  const value = (async () => {
    const stored = await idbGet<T>(key).catch(() => undefined);
    if (stored && stored.at > forcedAt) {
      if (Date.now() - stored.at < ttlMs) return stored.v;
      // stari zapis: vrati ga odmah, osvježi u pozadini
      fetchAndStore()
        .then((v) => cache.set(key, { at: Date.now(), value: Promise.resolve(v) }))
        .catch(() => {});
      return stored.v;
    }
    try {
      return await fetchAndStore();
    } catch (e) {
      if (stored) return stored.v;
      throw e;
    }
  })().catch((e) => { cache.delete(key); throw e; });
  cache.set(key, { at: Date.now(), value });
  return value;
}

export function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = fn().catch((e) => { cache.delete(key); throw e; });
  cache.set(key, { at: Date.now(), value });
  return value;
}
