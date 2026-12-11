"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ACCENTS, useSettings } from "@/lib/settings";
import { checkNewEpisodes, onNotificationTap } from "@/lib/notify";
import { startAutoSync } from "@/lib/sync";
import { startSimkl } from "@/lib/simkl";

/** Primjenjuje postavke izgleda i pokreće provjeru novih epizoda */
export function SettingsApplier() {
  const [{ accent, notifyNew }] = useSettings();
  const router = useRouter();

  useEffect(() => {
    const a = ACCENTS.find((x) => x.value === accent) ?? ACCENTS[0];
    const root = document.documentElement.style;
    root.setProperty("--color-accent", a.value);
    root.setProperty("--color-accent-soft", a.soft);
  }, [accent]);

  // nove epizode: pri pokretanju i kad se aplikacija vrati u prvi plan
  useEffect(() => {
    if (!notifyNew) return;
    const run = () => { if (document.visibilityState === "visible") checkNewEpisodes().catch(() => {}); };
    const t = setTimeout(run, 4000);
    document.addEventListener("visibilitychange", run);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", run); };
  }, [notifyNew]);

  useEffect(() => onNotificationTap((href) => router.push(href)), [router]);
  // sinkronizacija između uređaja (ako je spojena)
  useEffect(() => startAutoSync(), []);
  // Simkl praćenje (ako je spojen)
  useEffect(() => startSimkl(), []);
  return null;
}
