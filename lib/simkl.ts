"use client";

// Praćenje preko Simkla (simkl.com): status, ocjena i pogledane epizode idu na tvoj
// Simkl račun i obrnuto. Client ID (tvoja Simkl aplikacija) i token spremljeni su samo
// na uređaju. Šalje se samo što se promijenilo; brisanja se nikad ne šalju, pa aplikacija
// ne može obrisati tvoju povijest na Simklu.

import { readProgress, isWatched } from "./progress";
import { library, readTracks, saveTrack, setStatus, trackKey, type LibEntry, type Status } from "./tracking";
import { findByImdb, getTv, img } from "./tmdb";
import { isPlayerOpen } from "./native";

const API = process.env.NEXT_PUBLIC_SIMKL_API || "https://api.simkl.com";
const APP = "lotustv";
const VERSION = "1.0";

const CLIENT = "lotus:simklClient";
const AUTH = "lotus:simklAuth";
const STATE = "lotus:simklState";
const SENT = "lotus:simklSent";
const EVT = "lotus:simkl";

interface Auth { access: string; refresh?: string; expiresAt?: number; legacy?: boolean; user?: string }
interface State { at?: number; err?: string; lastAll?: string; pulled?: boolean; pending?: number }
/** Što Simkl već zna o seriji (da se šalje samo razlika) */
interface Sent { status?: Status; score?: number; eps: string[]; remote?: number /* pogledano prema Simklu */ }

export interface SimklState { client: string; connected: boolean; user?: string; at?: number; error?: string; busy: boolean; pending: number }

const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") ?? d; } catch { return d; } };
const write = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
const emit = () => window.dispatchEvent(new Event(EVT));
const setState = (p: Partial<State>) => { write(STATE, { ...read<State>(STATE, {}), ...p }); emit(); };

let busy = false;

export function simklState(): SimklState {
  if (typeof window === "undefined") return { client: "", connected: false, busy: false, pending: 0 };
  const a = read<Auth | null>(AUTH, null);
  const s = read<State>(STATE, {});
  return { client: localStorage.getItem(CLIENT) ?? "", connected: Boolean(a?.access), user: a?.user, at: s.at, error: s.err, busy, pending: s.pending ?? 0 };
}
export function onSimklChange(cb: () => void) {
  window.addEventListener(EVT, cb);
  return () => window.removeEventListener(EVT, cb);
}
export function setSimklClient(id: string) {
  localStorage.setItem(CLIENT, id.trim());
  emit();
}

// ---------- HTTP ----------

class SimklError extends Error { constructor(msg: string, public status: number, public body?: unknown) { super(msg); } }

async function call<T>(path: string, opts: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const client = localStorage.getItem(CLIENT) ?? "";
  const url = new URL(API + path);
  url.searchParams.set("client_id", client);
  url.searchParams.set("app-name", APP);
  url.searchParams.set("app-version", VERSION);
  const headers: Record<string, string> = { "Content-Type": "application/json", "simkl-api-key": client };
  if (opts.auth !== false) {
    const a = await validAuth();
    if (a) headers.Authorization = `Bearer ${a.access}`;
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20_000);
  try {
    const r = await fetch(url, { method: opts.method ?? "GET", headers, body: opts.body ? JSON.stringify(opts.body) : undefined, signal: ctl.signal });
    const text = await r.text();
    let body: unknown = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (!r.ok) {
      if (r.status === 401 && opts.auth !== false) {
        localStorage.removeItem(AUTH);
        throw new SimklError("Prijava na Simkl je istekla, prijavi se ponovno", 401, body);
      }
      const msg = (body as { error_description?: string; message?: string; error?: string } | null);
      throw new SimklError(msg?.error_description || msg?.message || msg?.error || `Simkl: greška ${r.status}`, r.status, body);
    }
    return body as T;
  } catch (e) {
    if (e instanceof SimklError) throw e;
    throw new SimklError((e as Error).name === "AbortError" ? "Simkl ne odgovara" : "Nema veze sa Simklom", 0);
  } finally {
    clearTimeout(t);
  }
}

/** Token, osvježen ako uskoro istječe */
async function validAuth(): Promise<Auth | null> {
  const a = read<Auth | null>(AUTH, null);
  if (!a?.access || a.legacy || !a.refresh || !a.expiresAt || a.expiresAt - Date.now() > 86_400_000) return a;
  try {
    const t = await call<TokenResponse>("/oauth2/token", { method: "POST", auth: false, body: { client_id: localStorage.getItem(CLIENT), grant_type: "refresh_token", refresh_token: a.refresh } });
    const n = { ...a, ...fromToken(t) };
    write(AUTH, n);
    return n;
  } catch (e) {
    // istekao: prijava ispočetka; bez mreže: probaj sa starim tokenom
    if (e instanceof SimklError && e.status >= 400 && e.status < 500) { localStorage.removeItem(AUTH); emit(); return null; }
    return a;
  }
}

interface TokenResponse { access_token: string; refresh_token?: string; expires_in?: number }
const fromToken = (t: TokenResponse): Auth => ({
  access: t.access_token,
  refresh: t.refresh_token,
  expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : undefined,
});

// ---------- prijava (kod na uređaju) ----------

export interface Login { code: string; url: string; expiresAt: number; done: Promise<void>; cancel: () => void }

/** Pokreni prijavu: prikaži kod, korisnik ga potvrdi na simkl.com, a aplikacija čeka. */
export async function startLogin(): Promise<Login> {
  const client = localStorage.getItem(CLIENT);
  if (!client) throw new Error("Upiši Client ID");
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sleep = (s: number) => new Promise<void>((r) => { timer = setTimeout(r, s * 1000); });

  type Device = { device_code: string; user_code: string; verification_uri?: string; verification_uri_complete?: string; verification_url?: string; expires_in: number; interval?: number };
  let d: Device;
  let legacy = false;
  try {
    d = await call<Device>("/oauth2/device", { method: "POST", auth: false, body: { client_id: client, scope: "media:read media:write" } });
  } catch (e) {
    if (e instanceof SimklError && (e.status === 401 || e.status === 403) && /client/i.test(e.message)) throw new Error("Simkl ne prepoznaje ovaj Client ID");
    if (e instanceof SimklError && e.status === 0) throw e;
    // starija prijava s PIN-om
    d = await call<Device & { result?: string }>(`/oauth/pin?client_id=${encodeURIComponent(client)}`, { auth: false });
    legacy = true;
  }
  const expiresAt = Date.now() + (d.expires_in || 900) * 1000;
  const url = d.verification_uri_complete || d.verification_uri || d.verification_url || "https://simkl.com/pin/";

  const done = (async () => {
    let interval = Math.max(2, d.interval ?? 5);
    while (!cancelled && Date.now() < expiresAt) {
      await sleep(interval);
      if (cancelled) return;
      let token: TokenResponse | null = null;
      try {
        if (legacy) {
          const r = await call<{ result: string; access_token?: string; message?: string }>(`/oauth/pin/${encodeURIComponent(d.user_code)}`, { auth: false });
          if (r.result === "OK" && r.access_token) token = { access_token: r.access_token };
          else if (/slow/i.test(r.message ?? "")) interval += 5;
        } else {
          token = await call<TokenResponse>("/oauth2/token", { method: "POST", auth: false, body: { client_id: client, grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: d.device_code } });
        }
      } catch (e) {
        const code = (e instanceof SimklError ? (e.body as { error?: string } | null)?.error : undefined) ?? "";
        if (code === "slow_down") interval += 5;
        else if (code === "access_denied") throw new Error("Prijava je odbijena na Simklu");
        else if (code === "expired_token") break;
        else if (code && code !== "authorization_pending") throw new Error(e instanceof Error ? e.message : "Prijava nije uspjela");
        // authorization_pending ili mreža: čekaj dalje
      }
      if (token) {
        write(AUTH, { ...fromToken(token), legacy });
        setState({ err: undefined, pulled: false, lastAll: undefined });
        localStorage.removeItem(SENT);
        try {
          const u = await call<{ user?: { name?: string } }>("/users/settings", { method: "POST" });
          if (u?.user?.name) write(AUTH, { ...read<Auth>(AUTH, fromToken(token)), user: u.user.name });
        } catch { /* ime nije bitno */ }
        emit();
        void syncSimkl();
        return;
      }
    }
    if (!cancelled) throw new Error("Kod je istekao, pokušaj ponovno");
  })();

  return { code: d.user_code, url, expiresAt, done, cancel: () => { cancelled = true; clearTimeout(timer); } };
}

export function disconnectSimkl() {
  for (const k of [AUTH, STATE, SENT]) localStorage.removeItem(k);
  emit();
}

// ---------- lokalno stanje → što treba poslati ----------

const TO_SIMKL: Record<Status, string> = { watching: "watching", plan: "plantowatch", completed: "completed", hold: "hold", dropped: "dropped" };
const FROM_SIMKL: Record<string, Status> = { watching: "watching", plantowatch: "plan", completed: "completed", hold: "hold", dropped: "dropped" };

const noHref = { drama: () => "", title: () => "", watch: () => "" };
type Ids = { tmdb?: number; imdb?: string };

function idsOf(e: LibEntry): Ids {
  const t = e.track;
  const keys = [e.key, t?.key, t?.metaId, e.progress?.metaId].filter(Boolean) as string[];
  const tmdb = t?.tmdbId ?? keys.map((k) => (k.startsWith("tmdb:") ? Number(k.slice(5)) : NaN)).find((n) => n > 0);
  const imdb = keys.find((k) => /^tt\d+$/.test(k));
  return { ...(tmdb ? { tmdb } : {}), ...(imdb ? { imdb } : {}) };
}
const idKey = (ids: Ids) => (ids.tmdb ? `tmdb:${ids.tmdb}` : ids.imdb ?? "");

/** Pogledane epizode serije kao "sezona:epizoda" → vrijeme */
function watchedOf(e: LibEntry, progress = readProgress(), remote = 0) {
  const metas = new Set([e.key, e.track?.key, e.track?.metaId, e.progress?.metaId].filter(Boolean));
  const out = new Map<string, number>();
  for (const p of Object.values(progress)) {
    if (!metas.has(p.metaId) || p.type === "movie" || !isWatched(p)) continue;
    const parts = p.videoId.split(":");
    const [s, ep] = parts.slice(-2).map(Number);
    if (parts.length >= 3 && s >= 0 && ep > 0) out.set(`${s}:${ep}`, p.updatedAt);
  }
  // ručno upisan broj epizoda bez povijesti (npr. gledano negdje drugdje): 1. sezona
  if (e.track?.eps && e.track.eps > remote && out.size === 0) for (let i = 1; i <= e.track.eps; i++) out.set(`1:${i}`, e.track.updatedAt);
  return out;
}

interface Plan {
  key: string;
  base: { title: string; year?: number; ids: Ids };
  status?: Status;
  score?: number | null; // null = ukloni ocjenu
  eps: Map<string, number>;
}

function plan(): Plan[] {
  const sent = read<Record<string, Sent>>(SENT, {});
  const progress = readProgress();
  const out: Plan[] = [];
  for (const e of library(noHref)) {
    const ids = idsOf(e);
    const key = idKey(ids);
    if (!key) continue;
    const s = sent[key] ?? { eps: [] };
    const have = new Set(s.eps);
    const eps = new Map([...watchedOf(e, progress, s.remote)].filter(([k]) => !have.has(k)));
    // status: samo ručno odabran (ili lista), inače ga Simkl sam zaključi iz gledanja
    const manual = e.track?.status ?? (e.status === "plan" ? "plan" : undefined);
    const status = manual && manual !== s.status ? manual : undefined;
    const score = (e.score ?? undefined) !== s.score ? (e.score ?? null) : undefined;
    if (!status && score === undefined && !eps.size) continue;
    const year = Number(e.year?.slice(0, 4)) || undefined;
    out.push({ key, base: { title: e.title, ...(year ? { year } : {}), ids }, status, score, eps });
  }
  return out;
}

const pendingCount = () => plan().length;

async function push() {
  const items = plan();
  if (!items.length) return;
  const sent = read<Record<string, Sent>>(SENT, {});
  const iso = (ms: number) => new Date(ms).toISOString();

  const lists = items.filter((p) => p.status);
  if (lists.length) await call("/sync/add-to-list", { method: "POST", body: { shows: lists.map((p) => ({ ...p.base, to: TO_SIMKL[p.status!] })) } });

  const hist = items.filter((p) => p.eps.size);
  if (hist.length) {
    await call("/sync/history", {
      method: "POST",
      body: {
        shows: hist.map((p) => {
          const seasons = new Map<number, { number: number; watched_at: string }[]>();
          for (const [k, at] of p.eps) {
            const [s, ep] = k.split(":").map(Number);
            seasons.set(s, [...(seasons.get(s) ?? []), { number: ep, watched_at: iso(at) }]);
          }
          return { ...p.base, seasons: [...seasons].sort((a, b) => a[0] - b[0]).map(([number, episodes]) => ({ number, episodes: episodes.sort((a, b) => a.number - b.number) })) };
        }),
      },
    });
  }

  const rate = items.filter((p) => typeof p.score === "number");
  if (rate.length) await call("/sync/ratings", { method: "POST", body: { shows: rate.map((p) => ({ ...p.base, rating: p.score, rated_at: iso(Date.now()) })) } });
  const unrate = items.filter((p) => p.score === null);
  if (unrate.length) await call("/sync/ratings/remove", { method: "POST", body: { shows: unrate.map((p) => p.base) } });

  for (const p of items) {
    const s = sent[p.key] ?? { eps: [] };
    sent[p.key] = {
      status: p.status ?? s.status,
      score: p.score === undefined ? s.score : p.score ?? undefined,
      eps: [...new Set([...s.eps, ...p.eps.keys()])],
      remote: s.remote,
    };
  }
  write(SENT, sent);
}

// ---------- Simkl → aplikacija ----------

interface SimklShow {
  status?: string;
  user_rating?: number | null;
  watched_episodes_count?: number;
  total_episodes_count?: number;
  show: { title: string; year?: number; ids: { simkl?: number; tmdb?: string | number; imdb?: string } };
}

async function pull(force = false) {
  const st = read<State>(STATE, {});
  const act = await call<{ all?: string; tv_shows?: { all?: string } }>("/sync/activities");
  const stamp = act?.tv_shows?.all ?? act?.all;
  if (!force && st.pulled && stamp && stamp === st.lastAll) return;

  const q = new URLSearchParams();
  if (st.pulled && st.lastAll) q.set("date_from", st.lastAll);
  const r = await call<{ shows?: SimklShow[] } | null>(`/sync/all-items/shows${q.toString() ? `?${q}` : ""}`);
  const sent = read<Record<string, Sent>>(SENT, {});

  for (const it of r?.shows ?? []) {
    let tmdb = Number(it.show.ids.tmdb) || undefined;
    const imdb = it.show.ids.imdb;
    if (!tmdb && imdb) tmdb = (await findByImdb(imdb).catch(() => null)) ?? undefined;
    if (!tmdb) continue;
    const key = trackKey(tmdb);
    const tracks = readTracks();
    let t = tracks[key] ?? Object.values(tracks).find((x) => x.tmdbId === tmdb || (imdb && x.metaId === imdb));
    if (!t) {
      // nova serija s tvog Simkl računa: podaci s TMDB-a
      const tv = await getTv(tmdb).catch(() => null);
      t = saveTrack(key, {
        tmdbId: tmdb,
        metaId: tv?.external_ids?.imdb_id || imdb || key,
        title: tv?.name ?? it.show.title,
        originalTitle: tv?.original_name,
        poster: img(tv?.poster_path, "w342"),
        backdrop: img(tv?.backdrop_path, "w1280"),
        year: tv?.first_air_date?.slice(0, 4) ?? (it.show.year ? String(it.show.year) : undefined),
        total: tv?.number_of_episodes ?? (it.total_episodes_count || undefined),
      });
    }
    const status = it.status ? FROM_SIMKL[it.status] : undefined;
    if (status && status !== t.status) t = setStatus(t, status);
    const score = it.user_rating || undefined;
    const watched = it.watched_episodes_count ?? 0;
    const patch: Parameters<typeof saveTrack>[1] = {};
    if (score !== t.score) patch.score = score;
    if (!t.total && it.total_episodes_count) patch.total = it.total_episodes_count;
    if (watched > (t.eps ?? 0)) patch.eps = watched;
    if (Object.keys(patch).length) t = saveTrack(t.key, patch);

    const sk = `tmdb:${tmdb}`;
    sent[sk] = { eps: sent[sk]?.eps ?? [], status, score, remote: watched };
    if (imdb && sent[imdb]) delete sent[imdb];
  }
  write(SENT, sent);
  setState({ lastAll: stamp, pulled: true });
}

// ---------- javno ----------

/** Jedan krug: prvi put povuci pa pošalji, inače pošalji pa povuci. */
export async function syncSimkl(opts: { pushOnly?: boolean; force?: boolean } = {}): Promise<boolean> {
  if (busy || !read<Auth | null>(AUTH, null)?.access || !localStorage.getItem(CLIENT)) return false;
  busy = true;
  emit();
  try {
    const first = !read<State>(STATE, {}).pulled;
    if (first) await pull(true);
    await push();
    if (!first && !opts.pushOnly) await pull(opts.force);
    setState({ at: Date.now(), err: undefined, pending: pendingCount() });
    return true;
  } catch (e) {
    setState({ err: (e as Error).message || "Simkl sinkronizacija nije uspjela", pending: pendingCount() });
    return false;
  } finally {
    busy = false;
    emit();
  }
}

let started = false;

/** Pokreni jednom: pri otvaranju, povratku u aplikaciju i ~15 s nakon promjene */
export function startSimkl() {
  if (started || typeof window === "undefined") return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const on = () => Boolean(read<Auth | null>(AUTH, null)?.access);
  const soon = (ms: number, o?: { pushOnly?: boolean }) => { clearTimeout(timer); timer = setTimeout(() => void syncSimkl(o), ms); };
  if (on()) soon(3000);
  // dok je player otvoren ne šalje se ništa; nakon zatvaranja ide sve odjednom
  const changed = () => { if (on() && !busy && !isPlayerOpen()) soon(15_000, { pushOnly: true }); };
  window.addEventListener("lotus:track", changed);
  window.addEventListener("lotus:progress", changed);
  window.addEventListener("lotus:player-closed", changed);
  // povratak iz vanjskog playera (Infuse): pošalji odmah
  window.addEventListener("lotus:flush", () => { if (on()) soon(300, { pushOnly: true }); });
  let last = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (!on()) return;
    if (document.visibilityState === "hidden") soon(0, { pushOnly: true });
    else if (Date.now() - last > 5 * 60_000) { last = Date.now(); soon(1000); }
  });
}

/** Stranica serije na Simklu (preusmjeravanje po id-u, bez prijave) */
export function simklHref(t: { tmdbId?: number; metaId?: string; key?: string; title: string; year?: string }) {
  const q = new URLSearchParams({ to: "Simkl", type: "show" });
  const tmdb = t.tmdbId ?? (t.key?.startsWith("tmdb:") ? Number(t.key.slice(5)) : undefined);
  if (tmdb) q.set("tmdb", String(tmdb));
  else if (t.metaId && /^tt\d+$/.test(t.metaId)) q.set("imdb", t.metaId);
  else { q.set("title", t.title); if (t.year) q.set("year", t.year.slice(0, 4)); }
  return `https://api.simkl.com/redirect?${q}`;
}
