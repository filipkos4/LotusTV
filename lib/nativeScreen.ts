"use client";

import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useCallback, useEffect, useRef, useState } from "react";

// Zajedničko za nativne (SwiftUI) ekrane: Početna, Biblioteka, serija, Pretraga, izvori.
// JS skuplja podatke i šalje stanje kao JSON; nativni ekran ga crta i javlja radnje.

export interface ScreenAction { name: string; value?: string; key?: string }

interface ScreenPlugin {
  show(o: { state: string }): Promise<void>;
  update(o: { state: string }): Promise<void>;
  hide(): Promise<void>;
  addListener(event: "action", cb: (a: ScreenAction) => void): Promise<PluginListenerHandle>;
}

const plugins = new Map<string, ScreenPlugin>();
function plugin(name: string): ScreenPlugin {
  let p = plugins.get(name);
  if (!p) { p = registerPlugin<ScreenPlugin>(name); plugins.set(name, p); }
  return p;
}

const available = (name: string) => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable(name);

/** Prostor koji zauzimaju web bočna traka (iPad/Mac) i nativna donja traka (iPhone) */
function screenInset() {
  const aside = document.querySelector("aside");
  const left = aside && getComputedStyle(aside).display !== "none" ? Math.round(aside.getBoundingClientRect().width) : 0;
  return { left, bottom: left ? 0 : 72 };
}

/**
 * Prikaži nativni ekran `name` dok je `state` zadan. Stanje se šalje samo kad se promijeni;
 * pri izlasku sa stranice ekran se sakrije. Vraća [aktivan, resend]: resend() ponovno
 * pošalje stanje i kad je isto (npr. "povuci za osvježavanje" čeka odgovor).
 */
export function useNativeScreen(name: string, state: object | null, onAction: (a: ScreenAction) => void): [boolean, () => void] {
  const [native, setNative] = useState(false);
  useEffect(() => setNative(available(name)), [name]);
  const act = useRef(onAction);
  act.current = onAction;
  const shown = useRef(false);
  const sent = useRef("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!native) return;
    const p = plugin(name);
    const h = p.addListener("action", (a) => act.current(a));
    const resize = () => setTick((n) => n + 1);
    window.addEventListener("resize", resize);
    return () => {
      h.then((x) => x.remove()).catch(() => {});
      window.removeEventListener("resize", resize);
      if (shown.current) { shown.current = false; sent.current = ""; p.hide().catch(() => {}); }
    };
  }, [native, name]);

  useEffect(() => {
    if (!native) return;
    if (!state) {
      // npr. izvori: odabran je web player, nativni ekran se makne
      if (shown.current) { shown.current = false; sent.current = ""; plugin(name).hide().catch(() => {}); }
      return;
    }
    const json = JSON.stringify({ ...state, inset: screenInset() });
    if (json === sent.current) return;
    sent.current = json;
    const p = plugin(name);
    if (!shown.current) { shown.current = true; p.show({ state: json }).catch(() => {}); }
    else p.update({ state: json }).catch(() => {});
  }, [native, name, state, tick]);

  const resend = useCallback(() => { sent.current = ""; setTick((n) => n + 1); }, []);
  return [native, resend];
}
