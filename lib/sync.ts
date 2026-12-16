"use client";

// Sinkronizacija između uređaja (iPhone, iPad, Mac) preko tvog privatnog GitHub Gista.
// Token je spremljen samo na uređaju. Gist je tajni ("secret") i sadrži samo povijest
// gledanja, listu, statuse i postavke po seriji: nikad ključeve (TMDB, addoni, debrid).
//
// Spajanje je "trosmjerno": uspoređuje se lokalno, udaljeno i zadnje zajedničko stanje,
// pa se brisanja ne vraćaju i ništa se ne gubi kad gledaš na dva uređaja.

import { isPlayerOpen } from "./native";

const API = process.env.NEXT_PUBLIC_SYNC_API || "https://api.github.com";
const FILE = "lotustv-sync.json";

/** Ključevi koji se sinkroniziraju (ništa s tajnama) */
const KEYS = { progress: "lotus:progress", mylist: "lotus:mylist", track: "lotus:track", series: "lotus:series" } as const;
type Name = keyof typeof KEYS;
type Coll = Record<string, unknown>;
type Snap = Record<Name, Coll>;

const TOKEN = "lotus:syncToken";
const GIST = "lotus:syncGist";
const BASE = "lotus:syncBase";
const AT = "lotus:syncAt";
const ERR = "lotus:syncErr";
const EVT = "lotus:sync";

export interface SyncState { connected: boolean; at?: number; error?: string; busy: boolean; gist?: string }

let busy = false;

export function syncState(): SyncState {
  if (typeof window === "undefined") return { connected: false, busy: false };
  return {
    connected: Boolean(localStorage.getItem(TOKEN)),
    at: Number(localStorage.getItem(AT)) || undefined,
    error: localStorage.getItem(ERR) || undefined,
    gist: localStorage.getItem(GIST) || undefined,
    busy,
  };
}
export function onSyncChange(cb: () => void) {
  window.addEventListener(EVT, cb);
  return () => window.removeEventListener(EVT, cb);
}
const emit = () => window.dispatchEvent(new Event(EVT));

// ---------- lokalni podaci ----------

function readRaw(name: Name): unknown {
  try { return JSON.parse(localStorage.getItem(KEYS[name]) ?? (name === "mylist" ? "[]" : "{}")); } catch { return name === "mylist" ? [] : {}; }
}
/** Lista je polje; za spajanje je pretvaramo u mapu po id-u */
function toColl(name: Name, raw: unknown): Coll {
  if (name !== "mylist") return (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Coll;
  const out: Coll = {};
  for (const x of (Array.isArray(raw) ? raw : []) as { id: number }[]) if (x && x.id != null) out[String(x.id)] = x;
  return out;
}
function fromColl(name: Name, c: Coll): unknown {
  if (name !== "mylist") return c;
  return Object.values(c).sort((a, b) => ((b as { addedAt?: number }).addedAt ?? 0) - ((a as { addedAt?: number }).addedAt ?? 0));
}
function localSnap(): Snap {
  return Object.fromEntries((Object.keys(KEYS) as Name[]).map((n) => [n, toColl(n, readRaw(n))])) as Snap;
}
const EVENTS: Partial<Record<Name, string>> = { progress: "lotus:progress", track: "lotus:track", mylist: "lotus:mylist" };
function writeLocal(s: Snap, prev: Snap) {
  for (const n of Object.keys(KEYS) as Name[]) {
    if (same(s[n], prev[n])) continue;
    localStorage.setItem(KEYS[n], JSON.stringify(fromColl(n, s[n])));
    if (EVENTS[n]) window.dispatchEvent(new Event(EVENTS[n]!));
  }
}

// ---------- spajanje ----------

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const stamp = (v: unknown) => {
  const o = v as { updatedAt?: number; addedAt?: number } | undefined;
  return o?.updatedAt ?? o?.addedAt ?? 0;
};

/** Trosmjerno spajanje jedne zbirke */
function merge3(base: Coll, local: Coll, remote: Coll): Coll {
  const out: Coll = {};
  const keys = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)]);
  for (const k of keys) {
    const b = base[k], l = local[k], r = remote[k];
    const inL = k in local, inR = k in remote, inB = k in base;
    if (inL && inR) {
      if (same(l, r)) out[k] = l;
      else if (inB && same(l, b)) out[k] = r; // promijenjeno samo udaljeno
      else if (inB && same(r, b)) out[k] = l; // promijenjeno samo lokalno
      else out[k] = stamp(r) > stamp(l) ? r : l; // oboje: novije pobjeđuje
    } else if (inL) {
      // nema ga udaljeno: ili je tamo obrisan (bio je u bazi, a lokalno nepromijenjen) ili je novi
      if (inB && same(l, b)) continue;
      out[k] = l;
    } else if (inR) {
      if (inB && same(r, b)) continue; // lokalno obrisan
      out[k] = r;
    }
  }
  return out;
}
function mergeSnap(base: Snap, local: Snap, remote: Snap): Snap {
  return Object.fromEntries((Object.keys(KEYS) as Name[]).map((n) => [n, merge3(base[n] ?? {}, local[n] ?? {}, remote[n] ?? {})])) as Snap;
}
const empty = (): Snap => ({ progress: {}, mylist: {}, track: {}, series: {} });
function normalize(x: unknown): Snap {
  const s = empty();
  const o = (x ?? {}) as Partial<Record<Name, unknown>>;
  for (const n of Object.keys(KEYS) as Name[]) s[n] = toColl(n === "mylist" ? "progress" : n, o[n]); // na Gistu je i lista mapa
  return s;
}

// ---------- GitHub Gist ----------

async function gh<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN);
  if (!token) throw new Error("Nije spojeno");
  const r = await fetch(API + path, {
    ...init,
    cache: "no-store",
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (r.status === 401) throw new Error("Token ne vrijedi ili je istekao");
  if (r.status === 403 || r.status === 404) throw new Error(path.startsWith("/gists/") && r.status === 404 ? "Gist nije pronađen" : "Token nema dozvolu za Gistove");
  if (!r.ok) throw new Error(`GitHub greška ${r.status}`);
  return r.json() as Promise<T>;
}
interface GistFile { content?: string; truncated?: boolean; raw_url?: string }
interface Gist { id: string; files: Record<string, GistFile>; description?: string }

async function findGist(): Promise<string | null> {
  for (let page = 1; page <= 5; page++) {
    const list = await gh<Gist[]>(`/gists?per_page=100&page=${page}&t=${Date.now()}`);
    const g = list.find((x) => x.files && FILE in x.files);
    if (g) return g.id;
    if (list.length < 100) break;
  }
  return null;
}
async function readGist(id: string): Promise<Snap> {
  const g = await gh<Gist>(`/gists/${id}?t=${Date.now()}`); // bez predmemorije (GitHub šalje max-age=60)
  const f = g.files[FILE];
  if (!f) return empty();
  let text = f.content ?? "";
  if (f.truncated && f.raw_url) text = await (await fetch(`${f.raw_url}?t=${Date.now()}`, { cache: "no-store" })).text();
  try { return normalize(JSON.parse(text).data); } catch { return empty(); }
}
const payload = (s: Snap) => JSON.stringify({ app: "LotusTV", version: 1, updatedAt: Date.now(), data: s });

// ---------- javno ----------

/** Spoji uređaj: provjeri token, pronađi ili napravi Gist i odmah sinkroniziraj */
export async function connectSync(token: string) {
  localStorage.setItem(TOKEN, token.trim());
  localStorage.removeItem(GIST);
  localStorage.removeItem(BASE);
  try {
    await gh("/user");
    const id = await findGist();
    if (id) localStorage.setItem(GIST, id);
    await syncNow();
    if (localStorage.getItem(ERR)) throw new Error(localStorage.getItem(ERR)!);
  } catch (e) {
    localStorage.removeItem(TOKEN);
    localStorage.removeItem(GIST);
    emit();
    throw e;
  }
}

export function disconnectSync() {
  for (const k of [TOKEN, GIST, BASE, AT, ERR]) localStorage.removeItem(k);
  emit();
}

/** Jedan krug: povuci, spoji, spremi lokalno, pošalji. */
export async function syncNow(): Promise<boolean> {
  if (busy || !localStorage.getItem(TOKEN)) return false;
  busy = true;
  emit();
  try {
    const local = localSnap();
    const base = (() => { try { return normalize(JSON.parse(localStorage.getItem(BASE) ?? "null")); } catch { return empty(); } })();
    let id = localStorage.getItem(GIST);
    let remote = empty();
    if (id) {
      try { remote = await readGist(id); } catch (e) {
        if ((e as Error).message !== "Gist nije pronađen") throw e;
        id = null; // obrisan na GitHubu: napravi novi
        localStorage.removeItem(GIST);
      }
    }
    const merged = mergeSnap(base, local, remote);
    if (!id) {
      const g = await gh<Gist>("/gists", { method: "POST", body: JSON.stringify({ description: "LotusTV sinkronizacija (privatno)", public: false, files: { [FILE]: { content: payload(merged) } } }) });
      id = g.id;
      localStorage.setItem(GIST, id);
    } else if (!same(merged, remote)) {
      await gh(`/gists/${id}`, { method: "PATCH", body: JSON.stringify({ files: { [FILE]: { content: payload(merged) } } }) });
    }
    writeLocal(merged, local);
    localStorage.setItem(BASE, JSON.stringify(merged));
    localStorage.setItem(AT, String(Date.now()));
    localStorage.removeItem(ERR);
    lastLocal = fingerprint();
    return true;
  } catch (e) {
    localStorage.setItem(ERR, (e as Error).message || "Sinkronizacija nije uspjela");
    return false;
  } finally {
    busy = false;
    emit();
  }
}

// ---------- automatski ----------

let lastLocal = "";
const fingerprint = () => (Object.values(KEYS) as string[]).map((k) => localStorage.getItem(k) ?? "").join("|");
let started = false;

/** Pokreni jednom (u layoutu): sinkronizira pri otvaranju, povratku u aplikaciju i nakon promjena. */
export function startAutoSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastRun = 0;
  const soon = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      // player se otvorio u međuvremenu: šalje se nakon zatvaranja (lotus:player-closed)
      if (isPlayerOpen()) { lastLocal = ""; return; }
      lastRun = Date.now();
      void syncNow();
    }, ms);
  };
  if (localStorage.getItem(TOKEN)) soon(1500);
  lastLocal = fingerprint();
  // lokalne promjene: slanje ~8 s nakon zadnje promjene. Dok je player otvoren ne šalje se
  // ništa (napredak se sprema svakih 10 s), nego sve odjednom nakon zatvaranja.
  const check = () => {
    if (!localStorage.getItem(TOKEN) || document.visibilityState !== "visible" || isPlayerOpen()) return;
    const f = fingerprint();
    if (f !== lastLocal) { lastLocal = f; soon(8000); }
  };
  // samo po događajima (bez periodične provjere: aplikacija ne budi procesor ni kad miruje)
  for (const e of [...Object.values(KEYS), "lotus:player-closed"]) window.addEventListener(e, () => setTimeout(check, 0));
  // povratak u aplikaciju: povuci s drugih uređaja; odlazak: pošalji odmah
  document.addEventListener("visibilitychange", () => {
    if (!localStorage.getItem(TOKEN)) return;
    // povlačenje s drugih uređaja najviše jednom u minuti (česta prebacivanja između aplikacija)
    if (document.visibilityState === "visible") { if (Date.now() - lastRun > 60_000) soon(500); }
    else if (fingerprint() !== lastLocal) void syncNow();
  });
  // povratak iz vanjskog playera (Infuse): pošalji odmah
  window.addEventListener("lotus:flush", () => { if (localStorage.getItem(TOKEN)) { lastLocal = fingerprint(); soon(300); } });
  // povremeno povuci (npr. dok je aplikacija otvorena na iPadu, a gledaš na iPhoneu)
  setInterval(() => { if (localStorage.getItem(TOKEN) && document.visibilityState === "visible" && !isPlayerOpen() && Date.now() - lastRun > 4 * 60_000) soon(0); }, 5 * 60 * 1000);
}
