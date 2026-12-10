"use client";

import { useEffect } from "react";
import { ACCENTS, useSettings } from "@/lib/settings";

/** Primjenjuje postavke izgleda (boja naglaska) na cijelu aplikaciju */
export function SettingsApplier() {
  const [{ accent }] = useSettings();
  useEffect(() => {
    const a = ACCENTS.find((x) => x.value === accent) ?? ACCENTS[0];
    const root = document.documentElement.style;
    root.setProperty("--color-accent", a.value);
    root.setProperty("--color-accent-soft", a.soft);
  }, [accent]);
  return null;
}
