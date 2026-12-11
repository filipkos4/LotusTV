/**
 * Čitanje JSON-a iz localStorage s pamćenjem: ponovno se parsira samo kad se tekst
 * promijenio. Povijest i statusi čitaju se na puno mjesta (biblioteka, gumbi, Simkl),
 * a parsiranje velikog JSON-a pri svakom čitanju je nepotrebno.
 * Vraćeni objekt je dijeljen: mijenja ga samo kod koji ga odmah i sprema.
 */
const cache = new Map<string, { raw: string | null; val: unknown }>();

export function readCached<T>(key: string, fallback: () => T): T {
  if (typeof window === "undefined") return fallback();
  const raw = localStorage.getItem(key);
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.val as T;
  let val: T;
  try { val = raw ? (JSON.parse(raw) ?? fallback()) : fallback(); } catch { val = fallback(); }
  cache.set(key, { raw, val });
  return val;
}
