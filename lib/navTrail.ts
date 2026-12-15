"use client";

// Pamti kojim smo putem došli (adrese po koracima povijesti), da "Natrag" zna preskočiti
// stranicu izvora i ne vrti se u krug serija → izvori → serija.

const KEY = "lotus:trail";
let stack: string[] = [];
let idx = 0;
let installed = false;

const norm = (u: string) => {
  const x = new URL(u, location.href);
  return x.pathname.replace(/\/+$/, "") + x.search;
};
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ stack, idx })); } catch {} };

export function installNavTrail() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (s && Array.isArray(s.stack)) { stack = s.stack; idx = s.idx; }
  } catch {}
  const at = (history.state as { __lt?: number } | null)?.__lt;
  if (typeof at === "number" && stack[at] === norm(location.href)) idx = at;
  else { stack = [...stack.slice(0, idx + 1), norm(location.href)]; idx = stack.length - 1; }
  const tag = (state: unknown, n: number) => ({ ...(state && typeof state === "object" ? state : {}), __lt: n });
  history.replaceState(tag(history.state, idx), "");
  const push = history.pushState.bind(history);
  const replace = history.replaceState.bind(history);
  history.pushState = (state, unused, url) => {
    if (url != null) { stack = [...stack.slice(0, idx + 1), norm(String(url))]; idx = stack.length - 1; save(); }
    push(tag(state, idx), unused, url);
  };
  history.replaceState = (state, unused, url) => {
    if (url != null) { stack[idx] = norm(String(url)); save(); }
    replace(tag(state, idx), unused, url);
  };
  window.addEventListener("popstate", (e) => {
    const n = (e.state as { __lt?: number } | null)?.__lt;
    if (typeof n === "number") idx = n;
    save();
  });
  save();
}

const isWatch = (u: string) => u.startsWith("/watch");

/** Koliko koraka natrag do prve stranice koja nije stranica izvora (0 = nema je) */
export function stepsBackSkippingWatch(): number {
  const cur = stack[idx];
  for (let k = 1; idx - k >= 0; k++) {
    const u = stack[idx - k];
    if (!isWatch(u) && u !== cur) return k;
  }
  return 0;
}

/** Je li prethodni korak upravo ova adresa */
export const previousIs = (href: string) => idx > 0 && stack[idx - 1] === norm(href);
