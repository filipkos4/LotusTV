"use client";

import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { ACCENTS, DEFAULT_SETTINGS, getSettings, resetSettings, setSettings, SUB_COLORS, SUB_LANG_CHOICES, type Settings } from "./settings";
import { clearProgress, isWatched, onProgressChange, readProgress, removeSeries } from "./progress";
import { HOME_ROW_TITLES, hasTmdb, setTmdbKey, testTmdb, tmdbKey } from "./tmdb";
import { addonHost, addonKey, catalogKey, catalogLabel, DEFAULT_ADDONS, getAddons, homeChoices, isOnHome, newAddon, saveAddons, setHomeCatalog } from "./addons/store";
import { fetchManifest, normalizeManifestUrl } from "./addons/client";
import type { InstalledAddon } from "./addons/types";
import { langName } from "./streams";
import { hasNativePlayer } from "./native";
import { readList } from "./mylist";
import { disconnectSimkl, onSimklChange, setSimklClient, simklState, startLogin, syncSimkl, type Login } from "./simkl";
import { connectSync, disconnectSync, onSyncChange, syncNow, syncState } from "./sync";
import { checkNewEpisodes, testNotification } from "./notify";
import { applyBackup, backupFileName, exportData, parseBackup, wipeData } from "./backup";

// Postavke kao pravi iOS (SwiftUI) ekran. JS i dalje drži sve podatke i radi sve poslove
// (sinkronizacija, Simkl, addoni); nativni ekran samo prikazuje stanje i javlja promjene.

interface SettingsPlugin {
  show(o: { state: string; page?: string }): Promise<void>;
  update(o: { state: string }): Promise<void>;
  hide(): Promise<void>;
  share(o: { filename: string; text: string }): Promise<void>;
  addListener(event: "change", cb: (d: { patch: Partial<Settings> }) => void): Promise<PluginListenerHandle>;
  addListener(event: "action", cb: (d: { name: string; value?: string; index?: number }) => void): Promise<PluginListenerHandle>;
}

const Native = registerPlugin<SettingsPlugin>("LotusSettings");
export const hasNativeSettings = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LotusSettings");

const RES_LABEL: Record<string, string> = { stream: "Izvori", subtitles: "Titlovi", catalog: "Katalozi", meta: "Podaci" };

type Msg = { id: number; page: string; text: string; ok: boolean };
let message: Msg | null = null;
let msgId = 0;
let tmdbStatus: "idle" | "checking" | "ok" | "bad" = "idle";
let addonBusy = false;
let syncWorking = false;
let login: Login | null = null;
let inset = { left: 0, bottom: 0 };

function say(page: string, text: string, ok = true) {
  message = { id: ++msgId, page, text, ok };
}

function stats() {
  const all = Object.values(readProgress());
  return {
    series: new Set(all.map((e) => e.metaId)).size,
    eps: all.filter(isWatched).length,
    hours: Math.round(all.reduce((a, e) => a + Math.min(e.time, e.duration || e.time), 0) / 3600),
  };
}

function history() {
  const m = new Map<string, { metaId: string; name: string; poster?: string; watched: number; started: number; last: number }>();
  for (const e of Object.values(readProgress())) {
    const g = m.get(e.metaId) ?? { metaId: e.metaId, name: e.name, poster: e.poster, watched: 0, started: 0, last: 0 };
    if (isWatched(e)) g.watched++;
    else g.started++;
    g.last = Math.max(g.last, e.updatedAt);
    m.set(e.metaId, g);
  }
  return [...m.values()].sort((a, b) => b.last - a.last).slice(0, 300);
}

const resNames = (a: InstalledAddon) =>
  a.manifest.resources.map((r) => (typeof r === "string" ? r : r.name)).filter((r) => r in RES_LABEL).map((r) => RES_LABEL[r]);

/** Sve što nativni ekran treba prikazati */
function state() {
  const s = getSettings();
  const addons = getAddons();
  const sk = simklState();
  const sy = syncState();
  if (tmdbStatus === "idle" && hasTmdb()) tmdbStatus = "ok";
  return {
    settings: { ...DEFAULT_SETTINGS, ...s },
    accents: ACCENTS.map((a) => ({ name: a.name, value: a.value })),
    subColors: SUB_COLORS,
    subLangChoices: SUB_LANG_CHOICES.map((code) => ({ code, name: langName(code) })),
    homeRows: HOME_ROW_TITLES,
    stats: stats(),
    tmdb: { key: tmdbKey() ?? "", status: tmdbStatus },
    addons: addons.map((a) => ({
      key: addonKey(a),
      name: a.manifest.name,
      version: a.manifest.version ?? "",
      host: addonHost(a),
      logo: a.manifest.logo ?? null,
      enabled: a.enabled,
      showCatalogs: a.showCatalogs,
      hasCatalogs: homeChoices(a.manifest).length > 0,
      catalogs: homeChoices(a.manifest).map((c) => ({ key: catalogKey(c), name: catalogLabel(c), on: isOnHome(a, c) })),
      resources: resNames(a),
    })),
    addonBusy,
    simkl: { client: sk.client, connected: sk.connected, user: sk.user ?? null, at: sk.at ?? null, error: sk.error ?? null, busy: sk.busy, pending: sk.pending, login: login ? { code: login.code, url: login.url } : null },
    sync: { connected: sy.connected, at: sy.at ?? null, error: sy.error ?? null, busy: sy.busy || syncWorking },
    history: history(),
    info: {
      build: process.env.NEXT_PUBLIC_BUILD ?? "lokalna",
      native: hasNativePlayer(),
      tmdb: hasTmdb(),
      addons: addons.length,
      enabled: addons.filter((a) => a.enabled).length,
      progress: Object.keys(readProgress()).length,
      list: readList().length,
      settingsCount: Object.keys(DEFAULT_SETTINGS).length,
    },
    message,
    inset,
  };
}

const json = () => JSON.stringify(state());
let open = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
/** Pošalji novo stanje (više promjena zaredom spoji u jedno slanje) */
function push() {
  if (!open) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { if (open) Native.update({ state: json() }).catch(() => {}); }, 30);
}

async function handle(name: string, value: string | undefined, index: number | undefined, nav: Nav) {
  const addons = getAddons();
  const at = (i?: number) => (i !== undefined && i >= 0 && i < addons.length ? i : -1);
  switch (name) {
    // ---- TMDB i addoni
    case "tmdbSave": {
      setTmdbKey(value ?? "");
      if (!value?.trim()) { tmdbStatus = "idle"; break; }
      tmdbStatus = "checking"; push();
      tmdbStatus = (await testTmdb()) ? "ok" : "bad";
      break;
    }
    case "addonInstall": {
      if (!value?.trim()) break;
      addonBusy = true; push();
      try {
        const manifestUrl = normalizeManifestUrl(value);
        const manifest = await fetchManifest(manifestUrl);
        if (manifest.behaviorHints?.configurationRequired) throw new Error("ovaj addon prvo treba konfigurirati na njegovoj stranici, a zatim zalijepiti URL koji dobiješ");
        const i = addons.findIndex((a) => a.manifestUrl === manifestUrl);
        const entry = newAddon(manifestUrl, manifest);
        saveAddons(i >= 0 ? addons.map((a, j) => (j === i ? { ...a, manifest } : a)) : [...addons, entry]);
        say("izvori", `Instaliran: ${manifest.name}`);
      } catch (e) {
        say("izvori", `Ne mogu učitati addon: ${(e as Error).message}`, false);
      } finally {
        addonBusy = false;
      }
      break;
    }
    case "addonEnabled":
    case "addonCatalogs": {
      const i = at(index);
      if (i < 0) break;
      const on = value === "1";
      saveAddons(addons.map((a, j) => (j === i ? { ...a, ...(name === "addonEnabled" ? { enabled: on } : { showCatalogs: on }) } : a)));
      break;
    }
    case "addonCatalog": {
      // value: "ključ|1" ili "all|0"
      const i = at(index);
      const [key, on] = (value ?? "").split("|");
      if (i < 0 || !key) break;
      saveAddons(addons.map((a, j) => (j === i ? setHomeCatalog(a, key, on === "1") : a)));
      break;
    }
    case "addonMove": {
      // index: s kojeg mjesta, value: na koje
      const from = at(index);
      const to = Number(value);
      if (from < 0 || !(to >= 0 && to < addons.length)) break;
      const next = [...addons];
      const [x] = next.splice(from, 1);
      next.splice(to, 0, x);
      saveAddons(next);
      break;
    }
    case "addonRefresh": {
      const i = at(index);
      if (i < 0) break;
      try {
        const manifest = await fetchManifest(addons[i].manifestUrl);
        saveAddons(getAddons().map((a, j) => (j === i ? { ...a, manifest } : a)));
        say("izvori", "Manifest osvježen");
      } catch (e) { say("izvori", (e as Error).message, false); }
      break;
    }
    case "addonRemove": {
      const i = at(index);
      if (i >= 0) saveAddons(addons.filter((_, j) => j !== i));
      break;
    }
    case "addonsReset": saveAddons(DEFAULT_ADDONS); break;

    // ---- Simkl
    case "simklLogin": {
      setSimklClient(value ?? "");
      try {
        login?.cancel();
        const l = await startLogin();
        login = l;
        l.done
          .then(() => { if (login === l) login = null; say("simkl", "Spojeno. Povlačim tvoju listu sa Simkla…"); push(); })
          .catch((e) => { if (login === l) login = null; say("simkl", (e as Error).message, false); push(); });
      } catch (e) { say("simkl", (e as Error).message, false); }
      break;
    }
    case "simklCancel": login?.cancel(); login = null; break;
    case "simklSync": void syncSimkl({ force: true }); break;
    case "simklDisconnect": disconnectSimkl(); break;

    // ---- Sinkronizacija
    case "syncConnect": {
      syncWorking = true; push();
      try { await connectSync(value ?? ""); say("sync", "Spojeno. Isti token upiši na ostalim uređajima."); }
      catch (e) { say("sync", (e as Error).message, false); }
      finally { syncWorking = false; }
      break;
    }
    case "syncNow": void syncNow(); break;
    case "syncDisconnect": disconnectSync(); break;

    // ---- Povijest
    case "historyRemove": if (value) removeSeries(value); break;
    case "historyClear": clearProgress(); break;

    // ---- Obavijesti
    case "notifyTest": {
      const ok = await testNotification();
      say("obavijesti", ok ? "Probna obavijest stiže za 3 sekunde" : "Obavijesti nisu dopuštene: iPhone Postavke → LotusTV → Obavijesti", ok);
      break;
    }
    case "notifyCheck": {
      const r = await checkNewEpisodes(true);
      say("obavijesti", `Provjereno: ${r.fresh} novih, ${r.scheduled} zakazanih obavijesti`);
      break;
    }

    // ---- Podaci
    case "export": await Native.share({ filename: backupFileName(), text: exportData() }).catch(() => {}); break;
    case "import": {
      const data = parseBackup(value ?? "");
      if (!data) { say("podaci", "Ovo nije ispravna LotusTV kopija.", false); break; }
      applyBackup(data);
      await hideAndReload(nav);
      return;
    }
    case "resetSettings": resetSettings(); say("podaci", "Postavke vraćene na zadano"); break;
    case "forgetLast": wipeData(["lotus:subLang", "lotus:binge"]); say("podaci", "Zaboravljeni zadnji titl i izvor"); break;
    case "clearList": wipeData(["lotus:mylist"]); await hideAndReload(nav); return;
    case "wipeAll": wipeData("all"); await hideAndReload(nav); return;

    // ---- Navigacija
    case "stats": nav.go("/stats/"); return;
  }
  push();
}

type Nav = { go: (href: string) => void; reload: () => void };

/** Zatvori nativne Postavke i pokreni aplikaciju ispočetka (nakon uvoza ili brisanja) */
async function hideAndReload(nav: Nav) {
  open = false;
  await Native.hide().catch(() => {});
  nav.reload();
}

/** Prikaži nativne Postavke; vraća funkciju koja ih skriva */
export function showNativeSettings(page: string | null, nav: Nav, layout: { left: number; bottom: number }): () => void {
  open = true;
  inset = layout;
  message = null;
  Native.show({ state: json(), page: page ?? undefined }).catch(() => {});

  const handles = [
    Native.addListener("change", ({ patch }) => { setSettings(patch); }),
    Native.addListener("action", ({ name, value, index }) => { void handle(name, value, index, nav); }),
  ];
  const events = ["lotus:settings", "storage", "lotus:simkl", "lotus:sync", "lotus:notify"];
  events.forEach((e) => window.addEventListener(e, push));
  const offs = [onProgressChange(push), onSimklChange(push), onSyncChange(push)];

  return () => {
    open = false;
    clearTimeout(pushTimer);
    login?.cancel();
    login = null;
    Native.hide().catch(() => {});
    handles.forEach((h) => h.then((x) => x.remove()).catch(() => {}));
    events.forEach((e) => window.removeEventListener(e, push));
    offs.forEach((f) => f());
  };
}

/** Promjena rasporeda (npr. iPad okrenut, bočna traka šira) */
export function setNativeSettingsInset(layout: { left: number; bottom: number }) {
  if (layout.left === inset.left && layout.bottom === inset.bottom) return;
  inset = layout;
  push();
}
