"use client";

// Glatki prijelaz: plakat koji dodirneš "raširi" se u veliku sliku na stranici serije
// (View Transitions API; iOS 18+ / Safari 18+). Bez podrške: obična navigacija.

import { useCallback, useEffect, useRef } from "react";

type VT = { finished: Promise<void>; ready: Promise<void> };
type DocVT = Document & { startViewTransition?: (cb: () => Promise<void> | void) => VT };

let pending: (() => void) | null = null;
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Pokreni navigaciju s prijelazom; `el` je slika koja se širi */
export function navigateWithHero(el: HTMLElement | null, go: () => void) {
  const d = document as DocVT;
  if (!d.startViewTransition || !el || reduced()) return go();
  el.style.viewTransitionName = "hero";
  const t = d.startViewTransition(
    () =>
      new Promise<void>((res) => {
        el.style.viewTransitionName = "";
        const timer = setTimeout(() => { pending = null; res(); }, 450);
        pending = () => { clearTimeout(timer); pending = null; res(); };
        go();
      }),
  );
  t.finished.finally(() => {
    document.querySelectorAll<HTMLElement>("[data-hero]").forEach((x) => (x.style.viewTransitionName = ""));
  }).catch(() => {});
}

/** Na odredišnoj stranici: ref za veliku sliku. Kad je spremna, javi prijelazu. */
export function useHeroTarget(ready: boolean) {
  const node = useRef<HTMLElement | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    node.current = el;
    if (el && pending) {
      el.dataset.hero = "1";
      el.style.viewTransitionName = "hero";
    }
  }, []);
  useEffect(() => {
    if (ready && pending) pending();
  }, [ready]);
  return ref;
}

/** Za kartice: klik pokreće prijelaz, dodir unaprijed učita podatke serije */
export function useHeroLink(href: string, push: (href: string) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const onClick = (e: React.MouseEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigateWithHero(ref.current, () => push(href));
  };
  const onPointerDown = () => {
    const m = href.match(/^\/drama\/\?id=(\d+)/);
    if (m) import("./tmdb").then((t) => t.getTv(m[1]).catch(() => {}));
  };
  return { ref, onClick, onPointerDown };
}
