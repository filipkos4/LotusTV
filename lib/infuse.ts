"use client";

import { saveProgress, type ProgressEntry } from "./progress";

// Infuse (vanjska aplikacija): otvara se x-callback-url linkom, a kad se player zatvori
// Infuse se vraća na lotustv://infuse/done s pozicijom (i udjelom) gledanja.

const PENDING = "lotus:infusePending";
type Pending = Omit<ProgressEntry, "time" | "updatedAt"> & { url: string };

export function infuseLink(o: { url: string; sub?: string; position?: number; filename?: string; entry: Pending }) {
  try { localStorage.setItem(PENDING, JSON.stringify(o.entry)); } catch {}
  const q = new URLSearchParams({ url: o.url });
  if (o.sub) q.set("sub", o.sub);
  if (o.position && o.position > 0) q.set("position", String(Math.floor(o.position)));
  if (o.filename) q.set("filename", o.filename);
  q.set("x-success", "lotustv://infuse/done");
  q.set("x-error", "lotustv://infuse/error");
  return `infuse://x-callback-url/play?${q.toString().replace(/\+/g, "%20")}`;
}

const num = (u: string, k: string) => {
  const m = new RegExp(`[?&]${k}=([0-9.]+)`).exec(u);
  return m ? Number(m[1]) : NaN;
};

function handle(u: unknown) {
  if (typeof u !== "string" || !u.startsWith("lotustv://infuse/")) return;
  let p: Pending | null = null;
  try { p = JSON.parse(localStorage.getItem(PENDING) ?? "null"); } catch {}
  localStorage.removeItem(PENDING);
  if (!p || !u.startsWith("lotustv://infuse/done")) return;
  const pos = num(u, "position");
  const frac = num(u, "progress");
  if (!(pos >= 0)) return;
  // trajanje: iz udjela koji Infuse javi, inače zapamćeno ili TMDB trajanje epizode
  const duration = frac > 0 && pos > 0 ? pos / frac : p.duration;
  const time = frac >= 0.99 && duration ? duration : pos;
  const { url: _url, ...entry } = p;
  void _url;
  saveProgress({ ...entry, time, duration, updatedAt: Date.now() });
  // isto kao zatvaranje VLC-a: pošalji sinkronizaciju i Simkl
  window.dispatchEvent(new Event("lotus:player-closed"));
}

let installed = false;
/** Povratak iz Infusea (i kad je aplikacija tek pokrenuta tim linkom) */
export function installInfuseReturn() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const w = window as unknown as { __lotusCallback?: string };
  handle(w.__lotusCallback);
  window.addEventListener("lotus:callback", () => handle(w.__lotusCallback));
}
