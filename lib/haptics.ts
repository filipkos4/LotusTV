"use client";

import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { getSettings } from "./settings";

/** Lagana vibracija na dodir (samo u iOS aplikaciji) */
export function tap(style: "light" | "medium" | "heavy" = "light") {
  if (!Capacitor.isNativePlatform() || !getSettings().haptics) return;
  const s = style === "heavy" ? ImpactStyle.Heavy : style === "medium" ? ImpactStyle.Medium : ImpactStyle.Light;
  Haptics.impact({ style: s }).catch(() => {});
}

export function selection() {
  if (!Capacitor.isNativePlatform() || !getSettings().haptics) return;
  Haptics.selectionChanged().catch(() => {});
}
