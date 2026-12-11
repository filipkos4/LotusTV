// Mala trajna pohrana (IndexedDB) za odgovore s mreže: aplikacija se otvara odmah
// s podacima od prošli put, a radi i bez interneta.
const DB = "lotus";
const STORE = "http";
let dbp: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbp;
}

export interface Stored<T = unknown> { at: number; v: T }

export async function idbGet<T>(key: string): Promise<Stored<T> | undefined> {
  const d = await db();
  if (!d) return undefined;
  return new Promise((resolve) => {
    try {
      const r = d.transaction(STORE).objectStore(STORE).get(key);
      r.onsuccess = () => resolve(r.result as Stored<T> | undefined);
      r.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

export async function idbSet(key: string, value: Stored): Promise<void> {
  const d = await db();
  if (!d) return;
  try { d.transaction(STORE, "readwrite").objectStore(STORE).put(value, key); } catch { /* puna pohrana: nije bitno */ }
}

/** Obriši zapise starije od maxAge (pozove se jednom pri pokretanju) */
export async function idbPrune(maxAgeMs: number): Promise<void> {
  const d = await db();
  if (!d) return;
  try {
    const store = d.transaction(STORE, "readwrite").objectStore(STORE);
    const r = store.openCursor();
    r.onsuccess = () => {
      const c = r.result;
      if (!c) return;
      if (Date.now() - (c.value as Stored).at > maxAgeMs) c.delete();
      c.continue();
    };
  } catch { /* ignore */ }
}

export async function idbClear(): Promise<void> {
  const d = await db();
  if (!d) return;
  try { d.transaction(STORE, "readwrite").objectStore(STORE).clear(); } catch { /* ignore */ }
}
