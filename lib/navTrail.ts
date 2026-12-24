"use client";

// Pamti kojim smo putem došli (adrese po koracima povijesti), da "Natrag" zna preskočiti
// stranicu izvora i ne vrti se u krug serija → izvori → serija.
// Koraci imaju apsolutni broj (spremljen i u history.state), a pamti se samo zadnjih MAX.

const KEY = "lotus:trail";
const MAX = 60;
let base = 0; // broj koraka prvog zapamćenog unosa
let stack: string[] = [];
let idx = 0; // apsolutni broj trenutnog koraka
let installed = false;

const at = (n: number) => stack[n - base];
const norm = (u: string) => {
  const x = new URL(u, location.href);
  return (x.pathname.replace(/\/+$/, "") || "/") + x.search;
};
const save = () => {
  if (stack.length > MAX) { const cut = stack.length - MAX; stack = stack.slice(cut); base += cut; }
  try { sessionStorage.setItem(KEY, JSON.stringify({ base, stack, idx })); } catch {}
};
function pushUrl(u: string) {
  // vratili smo se dalje od zapamćenog: kreni ispočetka od ovog koraka
  if (idx < base) { base = idx + 1; stack = []; }
  stack = [...stack.slice(0, idx - base + 1), u];
  idx = base + stack.length - 1;
  save();
}

export function installNavTrail() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (s && Array.isArray(s.stack)) { base = s.base ?? 0; stack = s.stack; idx = s.idx; }
  } catch {}
  const here = norm(location.href);
  const n = (history.state as { __lt?: number } | null)?.__lt;
  if (typeof n === "number" && at(n) === here) idx = n;
  else pushUrl(here);
  const tag = (state: unknown, i: number) => ({ ...(state && typeof state === "object" ? state : {}), __lt: i });
  history.replaceState(tag(history.state, idx), "");
  const push = history.pushState.bind(history);
  const replace = history.replaceState.bind(history);
  history.pushState = (state, unused, url) => {
    if (url != null) pushUrl(norm(String(url)));
    push(tag(state, idx), unused, url);
  };
  history.replaceState = (state, unused, url) => {
    if (url != null && idx >= base) { stack[idx - base] = norm(String(url)); save(); }
    replace(tag(state, idx), unused, url);
  };
  window.addEventListener("popstate", (e) => {
    const i = (e.state as { __lt?: number } | null)?.__lt;
    if (typeof i === "number") idx = i;
    save();
  });
  save();
}

const isWatch = (u: string) => u.startsWith("/watch");

/** Koliko koraka natrag do prve stranice koja nije stranica izvora (0 = nema je) */
function stepsBackSkippingWatch(): number {
  const cur = at(idx);
  for (let k = 1; idx - k >= base; k++) {
    const u = at(idx - k);
    if (u && !isWatch(u) && u !== cur) return k;
  }
  return 0;
}

let lastBack = 0;
/** Natrag jednom: dvostruki dodir je prije vraćao dva koraka (npr. na epizodu koja se sama pokrene) */
export function goBack(router: { back: () => void; push: (h: string) => void }) {
  const now = Date.now();
  if (now - lastBack < 1200) return;
  lastBack = now;
  // izvori iste serije nisu "natrag": preskoči ih (serija → izvori → serija → natrag = gdje si bio prije)
  const k = stepsBackSkippingWatch();
  if (k === 1) router.back();
  else if (k > 1) window.history.go(-k);
  else router.push("/");
}

/** Je li prethodni korak upravo ova adresa */
export const previousIs = (href: string) => idx - 1 >= base && at(idx - 1) === norm(href);
