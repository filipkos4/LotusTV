"use client";

import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useEffect } from "react";

/** Nativna donja traka (Liquid Glass) iz iOS aplikacije */
interface TabBarPlugin {
  configure(o: { items: { label: string; symbol: string; activeSymbol?: string }[]; selected: number }): Promise<void>;
  select(o: { index: number }): Promise<void>;
  setHidden(o: { hidden: boolean }): Promise<void>;
  addListener(event: "select", cb: (d: { index: number }) => void): Promise<PluginListenerHandle>;
}

export const TabBar = registerPlugin<TabBarPlugin>("TabBar");
export const hasNativeTabBar = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("TabBar");

let hidden = 0;
let desktop = false;
function sync() {
  if (hasNativeTabBar()) TabBar.setHidden({ hidden: hidden > 0 || desktop }).catch(() => {});
}

/** Na širokom zaslonu (iPad) je gornji izbornik, pa se donja traka skriva */
export function setTabBarDesktop(v: boolean) {
  desktop = v;
  sync();
}

/** Sakrij traku dok je otvoren donji prozor (inače bi ga prekrila) */
export function useHideTabBar(active = true) {
  useEffect(() => {
    if (!active) return;
    hidden++;
    sync();
    return () => {
      hidden--;
      sync();
    };
  }, [active]);
}
