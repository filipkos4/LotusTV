"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ACCENTS, getSettings, useSettings } from "@/lib/settings";
import { checkNewEpisodes, onNotificationTap, rescheduleNotifications } from "@/lib/notify";
import { startAutoSync } from "@/lib/sync";
import { startSimkl } from "@/lib/simkl";

/** Primjenjuje postavke izgleda i pokreće provjeru novih epizoda */
export function SettingsApplier() {
  const [{ accent, notifyNew, notifyHour }] = useSettings();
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

  // PRIVREMENO (samo grana za slike): obiđi nativne Postavke
  useEffect(() => {
    if (sessionStorage.getItem("shots")) return;
    sessionStorage.setItem("shots", "1");
    const now = Date.now();
    const ep = (id: string, name: string, t: number, d: number, ago: number) => [id, { videoId: id, metaId: id.split(":")[0], type: "series", name, time: t, duration: d, updatedAt: now - ago }];
    localStorage.setItem("lotus:progress", JSON.stringify(Object.fromEntries([
      ep("tt1:1:1", "Lotus u vatri", 2700, 2700, 1e6), ep("tt1:1:2", "Lotus u vatri", 2700, 2700, 9e5), ep("tt1:1:3", "Lotus u vatri", 900, 2700, 8e5),
      ep("tt2:1:1", "Mjesečeva rijeka", 2600, 2600, 5e7), ep("tt3:1:1", "Dugi put kući", 400, 2600, 9e7),
    ])));
    const pages = ["", "izvori", "player", "titlovi", "izgled", "povijest", "simkl", "podaci", "info"];
    let i = 0;
    const step = () => {
      router.push(pages[i] ? `/settings/?c=${pages[i]}` : "/settings/");
      i++;
      if (i < pages.length) setTimeout(step, 7000);
    };
    setTimeout(step, 4000);
  }, [router]);

  useEffect(() => onNotificationTap((href) => router.push(href)), [router]);
  // sinkronizacija između uređaja (ako je spojena)
  useEffect(() => startAutoSync(), []);
  // Simkl praćenje (ako je spojen)
  useEffect(() => startSimkl(), []);
  return null;
}
