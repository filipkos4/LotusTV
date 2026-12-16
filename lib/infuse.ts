"use client";

import { saveProgress, type ProgressEntry } from "./progress";
import { flashHud } from "./native";

// Infuse (vanjska aplikacija): otvara se x-callback-url linkom s popisom epizoda
// (za svaku url, position, filename, sub). Kad se player zatvori, Infuse se vraća na
// lotustv://infuse/done s adresom zadnje puštene epizode i pozicijom u sekundama.

const PENDING = "lotus:infusePending";
type Entry = Omit<ProgressEntry, "time" | "updatedAt">;
export type InfuseItem = { url: string; sub?: string; position?: number; filename?: string; entry: Entry };

export function infuseLink(items: InfuseItem[]) {
  try { localStorage.setItem(PENDING, JSON.stringify(items.map((i) => ({ url: i.url, entry: i.entry })))); } catch {}
  const q = new URLSearchParams();
  for (const i of items) {
    q.append("url", i.url);
    if (i.position && i.position > 0) q.append("position", String(Math.floor(i.position)));
    if (i.filename) q.append("filename", i.filename);
    if (i.sub) q.append("sub", i.sub);
  }
  q.set("x-success", "lotustv://infuse/done");
  q.set("x-error", "lotustv://infuse/error");
  return `infuse://x-callback-url/play?${q.toString().replace(/\+/g, "%20")}`;
}

function handle(u: unknown) {
  if (typeof u !== "string" || !u.startsWith("lotustv://infuse/")) return;
  let items: { url: string; entry: Entry }[] = [];
  try { items = JSON.parse(localStorage.getItem(PENDING) ?? "[]"); } catch {}
  localStorage.removeItem(PENDING);
  const q = new URLSearchParams(u.includes("?") ? u.slice(u.indexOf("?") + 1) : "");
  if (u.startsWith("lotustv://infuse/error")) {
    // x-callback-url šalje errorMessage (ili errorCode)
    const why = q.get("errorMessage") || q.get("error") || (q.get("errorCode") ? `greška ${q.get("errorCode")}` : "");
    return flashHud(why ? `Infuse: ${why}` : "Infuse nije mogao pustiti ovaj izvor", 3000);
  }
  if (!Array.isArray(items) || !items.length || !u.startsWith("lotustv://infuse/done")) return;
  const pos = Number(q.get("position"));
  const frac = Number(q.get("progress"));
  if (!q.has("position") || !(pos >= 0)) return;
  // koja je epizoda zadnja puštena; one prije nje su odgledane
  const back = q.get("url");
  const at = Math.max(0, items.findIndex((i) => i.url === back));
  const now = Date.now();
  items.slice(0, at).forEach(({ entry }, k) => {
    const d = entry.duration || 1;
    saveProgress({ ...entry, time: d, duration: d, updatedAt: now - (at - k) * 1000 });
  });
  const { entry } = items[at];
  // trajanje: iz udjela koji Infuse javi, inače zapamćeno ili TMDB trajanje epizode
  const duration = frac > 0 && pos > 0 ? pos / frac : entry.duration;
  const time = frac >= 0.99 && duration ? duration : pos;
  saveProgress({ ...entry, time, duration, updatedAt: now });
  // isto kao zatvaranje VLC-a (osvježi stranicu), a sinkronizacija i Simkl šalju odmah
  window.dispatchEvent(new Event("lotus:player-closed"));
  window.dispatchEvent(new Event("lotus:flush"));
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
