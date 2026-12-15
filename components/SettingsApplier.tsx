"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ACCENTS, getSettings, useSettings } from "@/lib/settings";
import { checkNewEpisodes, onNotificationTap, rescheduleNotifications } from "@/lib/notify";
import { startAutoSync } from "@/lib/sync";
import { startSimkl } from "@/lib/simkl";
import { installNavTrail } from "@/lib/navTrail";
import { installInfuseReturn } from "@/lib/infuse";
import { installPlayerEvents } from "@/lib/launch";

/** Primjenjuje postavke izgleda i pokreće provjeru novih epizoda */
export function SettingsApplier() {
  const [{ accent, notifyNew, notifyHour }] = useSettings();
  const router = useRouter();
  useEffect(() => { installNavTrail(); installInfuseReturn(); installPlayerEvents((h) => router.push(h)); }, [router]);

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

  // isključene obavijesti ili novo vrijeme: zakazane se brišu i (ako treba) zakažu iznova
  const notifyCfg = useRef<string | null>(null);
  useEffect(() => {
    const now = `${notifyNew}:${notifyHour}`;
    if (notifyCfg.current === null) {
      // prvi prikaz (hook kreće od zadanih vrijednosti): polazište su spremljene postavke
      const g = getSettings();
      notifyCfg.current = `${g.notifyNew}:${g.notifyHour}`;
      return;
    }
    const prev = notifyCfg.current;
    notifyCfg.current = now;
    if (prev !== now) {
      const t = setTimeout(() => { rescheduleNotifications().catch(() => {}); }, 600);
      return () => clearTimeout(t);
    }
  }, [notifyNew, notifyHour]);

  useEffect(() => onNotificationTap((href) => router.push(href)), [router]);
  // sinkronizacija između uređaja (ako je spojena)
  useEffect(() => startAutoSync(), []);
  // Simkl praćenje (ako je spojen)
  useEffect(() => startSimkl(), []);
  return null;
}
