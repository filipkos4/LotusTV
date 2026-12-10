"use client";

import { useRef, useState } from "react";
import { tap } from "./haptics";

/** Kad se prst digne, preglednik pošalje "click" na mjesto ispod prsta, a to je
 *  tada već pozadina otvorenog izbornika, koja bi ga odmah zatvorila. Taj jedan klik progutamo. */
function swallowNextClick() {
  const kill = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    cleanup();
  };
  const cleanup = () => {
    document.removeEventListener("click", kill, true);
    clearTimeout(t);
  };
  document.addEventListener("click", kill, true);
  const t = setTimeout(cleanup, 1500);
}

/**
 * Dugi pritisak (kao u iOS-u): nakon ~0,45 s otvori izbornik i zavibrira.
 * Ako prst krene skrolati, ništa se ne dogodi; obični dodir i dalje otvara karticu.
 * Desni klik mišem (Mac/iPad s mišem) radi isto.
 */
export function useLongPress(onLong: () => void, ms = 450) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const [pressing, setPressing] = useState(false);

  const cancel = () => {
    clearTimeout(timer.current);
    start.current = null;
    setPressing(false);
  };

  const handlers = {
    onTouchStart: (e: React.TouchEvent) => {
      fired.current = false;
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      setPressing(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        fired.current = true;
        setPressing(false);
        tap("medium");
        swallowNextClick();
        onLong();
      }, ms);
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = start.current;
      if (!s) return;
      if (Math.abs(e.touches[0].clientX - s.x) > 10 || Math.abs(e.touches[0].clientY - s.y) > 10) cancel();
    },
    onTouchEnd: cancel,
    onTouchCancel: cancel,
    // poslije dugog pritiska ne otvaraj karticu
    onClickCapture: (e: React.MouseEvent) => {
      if (fired.current) {
        e.preventDefault();
        e.stopPropagation();
        fired.current = false;
      }
    },
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      if (!fired.current) onLong();
    },
    style: { WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" } as React.CSSProperties,
  };
  return { handlers, pressing };
}
