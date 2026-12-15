"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AddonManager } from "./AddonManager";
import { LotusIcon } from "@/components/Logo";
import { TmdbKeyForm } from "./TmdbKeyForm";
import { Button, Choice, Group, Row, Segmented, Slider, Swatches, Toggle } from "./ui";
import { ACCENTS, DEFAULT_SETTINGS, resetSettings, SUB_COLORS, SUB_LANG_CHOICES, useSettings, type Settings } from "@/lib/settings";
import { clearProgress, isWatched, onProgressChange, readProgress, removeSeries, type ProgressEntry } from "@/lib/progress";
import { HOME_ROW_TITLES, hasTmdb } from "@/lib/tmdb";
import { getAddons } from "@/lib/addons/store";
import { langName } from "@/lib/streams";
import { hasNativePlayer } from "@/lib/native";
import { titleHref } from "@/lib/mappers";
import { disconnectSimkl, onSimklChange, setSimklClient, simklState, startLogin, syncSimkl, type Login, type SimklState } from "@/lib/simkl";
import { connectSync, disconnectSync, onSyncChange, syncNow, syncState, type SyncState } from "@/lib/sync";
import { canNotify, checkNewEpisodes, notifyPermission, testNotification } from "@/lib/notify";
import { hasNativeSettings, setNativeSettingsInset, showNativeSettings } from "@/lib/nativeSettings";
import { applyBackup, backupFileName, exportData, parseBackup, restartApp, wipeData } from "@/lib/backup";

type Glyph = { d: string; stroke?: boolean; o?: number };
type Cat = { id: string; title: string; desc: string; color: string; icon: Glyph[] };
const CATS: Cat[] = [
  { id: "izvori", title: "Izvori i addoni", desc: "TMDB ključ, AIOStreams, OpenSubtitles", color: "#d4472f", icon: [
    { d: "M6.5 5H10V4a2 2 0 0 1 4 0v1h3.5A1.5 1.5 0 0 1 19 6.5V10h1a2 2 0 0 1 0 4h-1v3.5a1.5 1.5 0 0 1-1.5 1.5H14v-1a2 2 0 0 0-4 0v1H6.5A1.5 1.5 0 0 1 5 17.5V14h1a2 2 0 0 0 0-4H5V6.5A1.5 1.5 0 0 1 6.5 5z" },
  ] },
  { id: "player", title: "Reprodukcija", desc: "Player, nastavak, sljedeća epizoda, kvaliteta", color: "#3b82f6", icon: [
    { d: "M5.5 4h13A3.5 3.5 0 0 1 22 7.5v9a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 2 16.5v-9A3.5 3.5 0 0 1 5.5 4zm4.5 4.6v6.8c0 .5.5.8 1 .5l5.4-3.4a.6.6 0 0 0 0-1L11 8.1c-.5-.3-1 0-1 .5z" },
  ] },
  { id: "titlovi", title: "Titlovi", desc: "Jezici, veličina, boja, pozadina", color: "#f59e0b", icon: [
    { d: "M5 3.5h14A2.5 2.5 0 0 1 21.5 6v9.5A2.5 2.5 0 0 1 19 18h-6l-4.6 3.4c-.5.4-1.2 0-1.2-.6V18H5a2.5 2.5 0 0 1-2.5-2.5V6A2.5 2.5 0 0 1 5 3.5zM6.5 8.2v1.9h11V8.2zm0 3.7v1.9h7.5v-1.9z" },
  ] },
  { id: "zvuk", title: "Zvuk", desc: "Mandarinski, kantonski, engleski", color: "#22c55e", icon: [
    { d: "M3.5 9h3l4.3-3.7c.5-.4 1.2-.1 1.2.6v12.2c0 .7-.7 1-1.2.6L6.5 15h-3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z" },
    { d: "M15 9.2a4 4 0 0 1 0 5.6M18 6.5a8 8 0 0 1 0 11", stroke: true },
  ] },
  { id: "obavijesti", title: "Obavijesti", desc: "Nove epizode serija koje pratiš", color: "#f97316", icon: [
    { d: "M12 2.5c.8 0 1.5.7 1.5 1.5v.6a6.5 6.5 0 0 1 5 6.4v3.5l1.7 2.3c.4.5 0 1.2-.6 1.2H4.4c-.6 0-1-.7-.6-1.2l1.7-2.3V11a6.5 6.5 0 0 1 5-6.4V4c0-.8.7-1.5 1.5-1.5zM9.5 19.5h5a2.5 2.5 0 0 1-5 0z" },
  ] },
  { id: "izgled", title: "Izgled i početna", desc: "Boja, opisi, redovi na početnoj", color: "#a855f7", icon: [
    { d: "M12 2.5a9.5 9.5 0 1 0 0 19c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.4-1-2.5 0-1 .8-1.6 1.8-1.6h2.2a4.7 4.7 0 0 0 4.7-4.7C21.5 6.2 17.3 2.5 12 2.5zM5.9 12a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0zm2.4-4.6a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0zm5 0a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0z" },
  ] },
  { id: "povijest", title: "Nastavi gledati", desc: "Kada je epizoda pogledana, povijest", color: "#ec4899", icon: [
    { d: "M4.2 13.5A8 8 0 1 0 6 6.3", stroke: true },
    { d: "M3.2 3.6 4 8.4l4.8-.7z" },
    { d: "M12 8v4.4l3 1.9", stroke: true },
  ] },
  { id: "simkl", title: "Simkl", desc: "Praćenje, statusi i ocjene na tvom računu", color: "#14b8a6", icon: [
    { d: "M5 4h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zm10.3 4.2-4.6 4.7-2-2-1.4 1.4 3.4 3.4 6-6.1zM8 19.8h8a1 1 0 0 1 0 2H8a1 1 0 0 1 0-2z" },
  ] },
  { id: "sync", title: "Sinkronizacija", desc: "iPhone, iPad i Mac: ista povijest i lista", color: "#0ea5e9", icon: [
    { d: "M19.5 10.5A7.8 7.8 0 0 0 6.2 6.6M4.5 13.5a7.8 7.8 0 0 0 13.3 3.9", stroke: true },
    { d: "M4 3.6 4.6 9l5-1.3zM20 20.4 19.4 15l-5 1.3z" },
  ] },
  { id: "podaci", title: "Podaci i kopija", desc: "Izvoz, uvoz, brisanje", color: "#64748b", icon: [
    { d: "M3.5 3.5h17A1.5 1.5 0 0 1 22 5v2.5A1.5 1.5 0 0 1 20.5 9h-17A1.5 1.5 0 0 1 2 7.5V5a1.5 1.5 0 0 1 1.5-1.5zM3.5 10.5h17V18a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18zm6 2.2a.9.9 0 0 0 0 1.8h5a.9.9 0 0 0 0-1.8z" },
  ] },
  { id: "info", title: "O aplikaciji", desc: "Verzija i stanje", color: "#3f0a1c", icon: [] },
];

const GROUPS = [["izvori", "player", "titlovi", "zvuk"], ["izgled", "povijest", "simkl", "obavijesti"], ["sync", "podaci", "info"]];

/** Ikona kategorije: puni glif na pločici u boji (stil iOS postavki) */
function Icon({ cat, size = 44 }: { cat: Cat; size?: number }) {
  return (
    <span
      className="relative flex shrink-0 items-center justify-center overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,.5),inset_0_1px_0_rgba(255,255,255,.3),inset_0_-1px_0_rgba(0,0,0,.18)]"
      style={{ width: size, height: size, borderRadius: size * 0.27, background: `linear-gradient(160deg, color-mix(in srgb, ${cat.color} 70%, white) 0%, ${cat.color} 55%, color-mix(in srgb, ${cat.color} 82%, black) 100%)` }}
    >
      {cat.id === "info" ? (
        <LotusIcon className="h-[72%] w-[72%] drop-shadow" />
      ) : (
        <svg viewBox="0 0 24 24" className="h-[64%] w-[64%] drop-shadow-[0_1px_1px_rgba(0,0,0,.25)]" aria-hidden>
          {cat.icon.map((g, i) =>
            g.stroke ? (
              <path key={i} d={g.d} fill="none" stroke="white" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <path key={i} d={g.d} fill="white" fillRule="evenodd" clipRule="evenodd" />
            ),
          )}
        </svg>
      )}
    </span>
  );
}

const AUDIO_LABEL: Record<Settings["audioLang"], string> = { zh: "Mandarinski", yue: "Kantonski", en: "Engleski", any: "Kako je u datoteci" };
const PLAYER_LABEL: Record<Settings["player"], string> = { vlc: "VLC player", infuse: "Infuse", auto: "Automatski player", web: "Ugrađeni player" };

/** Kratki pregled trenutnih postavki za popis kategorija (umjesto općenitog opisa) */
function useSummaries(s: Settings): Record<string, string> {
  const [live, setLive] = useState({ simkl: "", sync: "", sources: "" });
  useEffect(() => {
    const f = () => {
      const sk = simklState();
      const sy = syncState();
      const addons = getAddons().filter((a) => a.enabled).length;
      setLive({
        simkl: sk.connected ? (sk.error ? "Greška pri sinkronizaciji" : `Spojeno${sk.user ? `: ${sk.user}` : ""}`) : "Nije spojeno",
        sync: sy.connected ? (sy.error ? "Greška pri sinkronizaciji" : "Spojeno s GitHubom") : "Nije spojeno",
        sources: `${hasTmdb() ? "TMDB spojen" : "Nema TMDB ključa"} · ${addons} ${addons === 1 ? "addon" : "addona"}`,
      });
    };
    f();
    const a = onSimklChange(f);
    const b = onSyncChange(f);
    return () => { a(); b(); };
  }, []);
  const langs = s.subLangs.slice(0, 2).map(langName).join(", ") + (s.subLangs.length > 2 ? "…" : "");
  return {
    izvori: live.sources,
    player: `${PLAYER_LABEL[s.player]} · ${s.preferredQuality}${s.autoplayNext ? " · sljedeća sama" : ""}`,
    titlovi: s.subAuto ? `${langs} · ${s.subSize} %` : `Ručno · ${s.subSize} %`,
    zvuk: AUDIO_LABEL[s.audioLang],
    obavijesti: s.notifyNew ? `Uključeno · u ${s.notifyHour}:00` : "Isključeno",
    izgled: `${ACCENTS.find((a) => a.value === s.accent)?.name ?? "Cinober"} · opisi ${s.descLang === "hr" ? "na hrvatskom" : "na engleskom"}`,
    povijest: s.cwShow ? `Pogledano nakon ${s.cwWatchedAt} %` : "Skriveno na početnoj",
    simkl: live.simkl,
    sync: live.sync,
    podaci: "Izvoz, uvoz, brisanje",
    info: `Verzija ${process.env.NEXT_PUBLIC_BUILD ?? "lokalna"}`,
  };
}

export function SettingsClient() {
  // iOS aplikacija: Postavke su pravi nativni (SwiftUI) ekran
  const [mode, setMode] = useState<"?" | "web" | "native">("?");
  useEffect(() => setMode(hasNativeSettings() ? "native" : "web"), []);
  if (mode === "?") return <div className="min-h-svh" />;
  return mode === "native" ? <NativeSettingsHost /> : <WebSettings />;
}

function NativeSettingsHost() {
  const params = useSearchParams();
  const router = useRouter();
  const page = params.get("c");
  useEffect(() => {
    // iPad/Mac: lijevo je bočna traka; iPhone: dolje je nativna traka s karticama
    const layout = () => {
      const aside = document.querySelector("aside");
      const left = aside && getComputedStyle(aside).display !== "none" ? Math.round(aside.getBoundingClientRect().width) : 0;
      return { left, bottom: left ? 0 : 72 };
    };
    const hide = showNativeSettings(page, { go: (h) => router.push(h), reload: restartApp }, layout());
    const f = () => setNativeSettingsInset(layout());
    window.addEventListener("resize", f);
    return () => { window.removeEventListener("resize", f); hide(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  return <div className="min-h-svh" />;
}

function WebSettings() {
  const params = useSearchParams();
  const router = useRouter();
  const c = params.get("c");
  const cat = CATS.find((x) => x.id === c);
  const [s, set] = useSettings();
  const sum = useSummaries(s);

  const go = (id: string | null) => {
    router.push(id ? `/settings/?c=${id}` : "/settings/");
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pt-[calc(env(safe-area-inset-top)+3.5rem)] md:px-8 md:pt-[calc(env(safe-area-inset-top)+3rem)]">
      {/* traka ispod sata: sadržaj koji se listanjem podvuče ne miješa se sa statusnom trakom */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top)] bg-bg/75 backdrop-blur-xl md:hidden" />
      <div className="md:grid md:grid-cols-[280px_1fr] md:gap-10">
        {/* Popis kategorija: na mobitelu samo kad nijedna nije otvorena */}
        <nav className={cat ? "hidden md:block" : ""}>
          <h1 className="mb-5 text-[2.4rem] font-black leading-none tracking-tight md:text-4xl">Postavke</h1>
          <ProfileCard />
          <div className="mt-5 space-y-6">
            {GROUPS.map((ids) => (
              <div key={ids[0]} className="overflow-hidden rounded-[1.25rem] bg-[#1c1c1f] ring-1 ring-white/[.06]">
                {ids.map((id) => CATS.find((x) => x.id === id)!).map((x) => (
                  <button
                    key={x.id}
                    onClick={() => go(x.id)}
                    className={`group flex w-full items-center gap-3.5 pl-3.5 text-left transition active:bg-white/[.08] ${cat?.id === x.id ? "md:bg-white/[.09]" : "hover:bg-white/[.04]"}`}
                  >
                    <Icon cat={x} size={32} />
                    <span className="flex min-w-0 flex-1 items-center gap-2 border-b border-white/[.07] py-3 pr-3.5 group-last:border-0">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px] font-medium leading-tight">{x.title}</span>
                        <span className="block truncate text-[13px] text-fg/45">{sum[x.id] || x.desc}</span>
                      </span>
                      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-fg/30" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </nav>

        <div className={cat ? "" : "hidden md:block"}>
          {cat && (
            <button onClick={() => go(null)} className="mb-4 flex items-center gap-0.5 text-[17px] font-medium text-accent-soft active:opacity-60 md:hidden">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
              Postavke
            </button>
          )}
          <div className="mb-6 flex items-center gap-3">
            <Icon cat={cat ?? CATS[1]} size={48} />
            <div>
              <h2 className="text-2xl font-black tracking-tight md:text-3xl">{(cat ?? CATS[1]).title}</h2>
              <p className="text-sm text-muted">{(cat ?? CATS[1]).desc}</p>
            </div>
          </div>
          <Panel id={cat?.id ?? "player"} s={s} set={set} />
        </div>
      </div>
    </div>
  );
}

/** Kartica profila na vrhu (kao Apple ID u iOS postavkama) */
function ProfileCard() {
  const [st, setSt] = useState({ series: 0, eps: 0, hours: 0 });
  const [sync, setSync] = useState(false);
  useEffect(() => {
    const f = () => {
      const all = Object.values(readProgress());
      const done = all.filter(isWatched);
      setSt({ series: new Set(all.map((e) => e.metaId)).size, eps: done.length, hours: Math.round(all.reduce((a, e) => a + Math.min(e.time, e.duration || e.time), 0) / 3600) });
    };
    f();
    const s = () => setSync(syncState().connected);
    s();
    const off = onSyncChange(s);
    const off2 = onProgressChange(f);
    return () => { off(); off2(); };
  }, []);
  return (
    <Link href="/stats/" className="group relative block overflow-hidden rounded-[1.25rem] bg-[#1c1c1f] p-4 ring-1 ring-white/[.06] transition active:scale-[0.99]">
      <div aria-hidden className="absolute -right-10 -top-16 h-40 w-40 rounded-full bg-accent/25 blur-3xl" />
      <div className="relative flex items-center gap-3.5">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#5a0f26] to-[#16060c] ring-1 ring-white/15">
          <LotusIcon className="h-8 w-8" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[19px] font-bold leading-tight">LotusTV</p>
          <p className="text-[13px] text-fg/50">{sync ? "Sinkronizirano s GitHubom" : "Samo na ovom uređaju"}</p>
        </div>
      </div>
      <div className="relative mt-4 grid grid-cols-3 divide-x divide-white/[.08] rounded-xl bg-black/25 py-2.5 text-center">
        {[[st.series, "serija"], [st.eps, "epizoda"], [st.hours, "sati"]].map(([v, l]) => (
          <div key={l}><p className="text-lg font-black tabular-nums">{v}</p><p className="text-[11px] font-semibold uppercase tracking-wide text-fg/45">{l}</p></div>
        ))}
      </div>
      <div className="relative mt-3 flex items-center gap-2 border-t border-white/[.07] pt-3 text-[15px] font-semibold">
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-accent-soft" fill="currentColor"><path d="M4 20h3V11H4v9Zm6.5 0h3V4h-3v16ZM17 20h3v-6h-3v6Z" /></svg>
        <span className="flex-1">Statistika i godišnji pregled</span>
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-fg/30" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
      </div>
    </Link>
  );
}

type P = { s: Settings; set: (p: Partial<Settings>) => void };

function Panel({ id, s, set }: P & { id: string }) {
  switch (id) {
    case "izvori": return <Sources />;
    case "player": return <Playback s={s} set={set} />;
    case "titlovi": return <Subtitles s={s} set={set} />;
    case "zvuk": return <Audio s={s} set={set} />;
    case "izgled": return <Looks s={s} set={set} />;
    case "povijest": return <History s={s} set={set} />;
    case "podaci": return <Data />;
    case "obavijesti": return <Notifications s={s} set={set} />;
    case "simkl": return <Simkl />;
    case "sync": return <Sync />;
    default: return <About />;
  }
}

// ---------- Izvori ----------
function Sources() {
  return (
    <>
      <Group title="TMDB" footer="Posteri, opisi, glumci s fotografijama i slike epizoda.">
        <div className="px-4 pb-3"><TmdbKeyForm /></div>
      </Group>
      <h3 className="mb-2 mt-8 px-4 text-xs font-semibold uppercase tracking-wider text-muted">Addoni</h3>
      <p className="px-4 text-xs leading-relaxed text-muted">
        Zalijepi URL do <code className="text-fg">manifest.json</code> bilo kojeg Stremio addona. Redoslijed određuje redoslijed izvora.
      </p>
      <AddonManager />
    </>
  );
}

// ---------- Reprodukcija ----------
function Playback({ s, set }: P) {
  const sec = (v: number) => `${v} s`;
  return (
    <>
      <Group title="Player" footer="VLC player pušta sve: MKV, HEVC, DTS, AC3 i titlove ugrađene u video. Radi samo u iOS aplikaciji.">
        <Choice
          value={s.player}
          onChange={(player) => set({ player })}
          options={[
            { value: "vlc", label: "Uvijek VLC player", desc: "Preporučeno. Sve se pušta u VLC playeru preko cijelog zaslona." },
            { value: "infuse", label: "Infuse", desc: "Otvara izvor u aplikaciji Infuse (s titlom i nastavkom). Kad zatvoriš Infuse, LotusTV zapamti dokle si stigao." },
            { value: "auto", label: "Automatski", desc: "MP4 u ugrađenom playeru, a MKV/DTS u VLC playeru." },
            { value: "web", label: "Ugrađeni player", desc: "Sustavni player. VLC samo ako izvor ne radi." },
          ]}
        />
      </Group>

      <Group title="Kontrole">
        <Row label="Preskakanje" desc="Gumbi ← → i dvostruki dodir">
          <Segmented value={s.seekStep} onChange={(seekStep) => set({ seekStep })} options={[5, 10, 15, 30].map((v) => ({ value: v, label: sec(v) }))} />
        </Row>
        <Row label="Brzina reprodukcije" stack>
          <Segmented value={s.speed} onChange={(speed) => set({ speed })} options={[0.75, 1, 1.25, 1.5, 2].map((v) => ({ value: v, label: `${v}×` }))} />
        </Row>
        <Row label="Prikaz slike" desc="Popuni: slika preko cijelog zaslona (rubovi se odrežu)">
          <Segmented value={s.videoFit} onChange={(videoFit) => set({ videoFit })} options={[{ value: "fit", label: "Prilagodi" }, { value: "fill", label: "Popuni" }]} />
        </Row>
      </Group>

      <Group title="Nastavak i epizode">
        <Row label="Nastavi gdje sam stao">
          <Toggle checked={s.resume === "auto"} onChange={(v) => set({ resume: v ? "auto" : "start" })} />
        </Row>
        <Row label="Automatski pusti sljedeću epizodu">
          <Toggle checked={s.autoplayNext} onChange={(autoplayNext) => set({ autoplayNext })} />
        </Row>
        {s.autoplayNext && (
          <Row label="Odbrojavanje prije sljedeće" stack>
            <Segmented value={s.nextCountdown} onChange={(nextCountdown) => set({ nextCountdown })} options={[0, 5, 10, 15, 30].map((v) => ({ value: v, label: v ? sec(v) : "Odmah" }))} />
          </Row>
        )}
        {s.autoplayNext && (
          <Row label="Preskoči odjavnu špicu" desc="Kad je poznato gdje počinje špica (MKV poglavlje ili označeno u playeru), sljedeća epizoda kreće odmah uz kratko odbrojavanje. Uvijek možeš stisnuti „Gledaj špicu”.">
            <Toggle checked={s.outroAutoNext} onChange={(outroAutoNext) => set({ outroAutoNext })} />
          </Row>
        )}
      </Group>

      <Group title="Uvod (opening)" footer="Gumb „Preskoči uvod” pojavi se u prvih 6 minuta. Prvi put preskače zadano vrijeme, a točan uvod možeš označiti u VLC playeru (⋯ gore desno). Uvod se pamti za cijelu seriju, a iz MKV poglavlja „Opening” prepoznaje se sam.">
        <Row label="Automatski preskoči zapamćeni uvod">
          <Toggle checked={s.introAutoSkip} onChange={(introAutoSkip) => set({ introAutoSkip })} />
        </Row>
        <Row label="Prvo preskakanje" stack>
          <Segmented value={s.introDefault} onChange={(introDefault) => set({ introDefault })} options={[60, 90, 120, 150].map((v) => ({ value: v, label: `${v} s` }))} />
        </Row>
      </Group>

      <Group title="Izvori" footer="Automatski odabir pušta najbolji izvor u željenoj kvaliteti čim se epizoda otvori.">
        <Row label="Automatski odaberi izvor">
          <Toggle checked={s.autoPickSource} onChange={(autoPickSource) => set({ autoPickSource })} />
        </Row>
        <Row label="Željena kvaliteta" stack>
          <Segmented value={s.preferredQuality} onChange={(preferredQuality) => set({ preferredQuality })} options={(["4K", "1080p", "720p"] as const).map((v) => ({ value: v, label: v }))} />
        </Row>
        <Row label="Sakrij izvore koji se ne mogu pustiti" desc="Torrenti bez debrida i vanjske stranice">
          <Toggle checked={s.hideUnplayable} onChange={(hideUnplayable) => set({ hideUnplayable })} />
        </Row>
      </Group>

      <Group title="Mreža (VLC)" footer="Veći međuspremnik: manje zastajkivanja na sporoj mreži, ali sporiji početak i premotavanje.">
        <Row label="Međuspremnik" stack>
          <Segmented value={s.networkCache} onChange={(networkCache) => set({ networkCache })} options={[{ value: 1000, label: "1 s" }, { value: 3000, label: "3 s" }, { value: 6000, label: "6 s" }, { value: 10000, label: "10 s" }]} />
        </Row>
      </Group>
    </>
  );
}

// ---------- Titlovi ----------
function subtitlePreviewStyle(s: Settings): React.CSSProperties {
  return {
    color: s.subColor,
    fontSize: `${(s.subSize / 100) * 1.15}rem`,
    fontWeight: s.subBold ? 700 : 500,
    background: s.subBg > 0 ? `rgba(0,0,0,${s.subBg / 100})` : "transparent",
    textShadow: s.subOutline ? "0 0 3px #000, 0 0 3px #000, 1px 1px 2px #000" : "none",
    padding: "0.1em 0.4em",
    borderRadius: 4,
    lineHeight: 1.35,
  };
}

function Subtitles({ s, set }: P) {
  const move = (i: number, d: number) => {
    const l = [...s.subLangs];
    [l[i], l[i + d]] = [l[i + d], l[i]];
    set({ subLangs: l });
  };
  const missing = SUB_LANG_CHOICES.filter((l) => !s.subLangs.includes(l));
  return (
    <>
      {/* Pregled */}
      <div className="relative mb-7 aspect-video overflow-hidden rounded-2xl bg-gradient-to-br from-[#2b1830] via-[#13202e] to-[#0c0c10] ring-1 ring-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_30%,rgba(255,200,120,.25),transparent_60%)]" />
        <div className="absolute inset-x-0 bottom-[8%] text-center">
          <span style={subtitlePreviewStyle(s)}>Ovo je pregled titla – čćžšđ</span>
        </div>
      </div>

      <Group title="Automatski">
        <Row label="Automatski uključi titlove" desc="Prvi jezik s popisa ispod koji postoji, ili zadnji koji si sam odabrao">
          <Toggle checked={s.subAuto} onChange={(subAuto) => set({ subAuto })} />
        </Row>
      </Group>

      <Group title="Redoslijed jezika" footer="Gore je jezik koji se prvi traži. Isti redoslijed vrijedi i u izborniku titlova.">
        {s.subLangs.map((l, i) => (
          <div key={l} className="flex items-center gap-2 border-b border-white/5 px-4 py-2.5 last:border-0">
            <span className="w-6 text-sm tabular-nums text-muted">{i + 1}.</span>
            <span className="flex-1 font-medium">{langName(l)}</span>
            <button disabled={i === 0} onClick={() => move(i, -1)} className="rounded-lg px-2.5 py-1 hover:bg-white/10 disabled:opacity-25" aria-label="Gore">↑</button>
            <button disabled={i === s.subLangs.length - 1} onClick={() => move(i, 1)} className="rounded-lg px-2.5 py-1 hover:bg-white/10 disabled:opacity-25" aria-label="Dolje">↓</button>
            <button disabled={s.subLangs.length === 1} onClick={() => set({ subLangs: s.subLangs.filter((x) => x !== l) })} className="rounded-lg px-2.5 py-1 text-accent-soft hover:bg-white/10 disabled:opacity-25" aria-label="Ukloni">✕</button>
          </div>
        ))}
        {missing.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-4 py-3">
            {missing.map((l) => (
              <button key={l} onClick={() => set({ subLangs: [...s.subLangs, l] })} className="rounded-full bg-white/10 px-3 py-1 text-xs hover:bg-white/20">
                + {langName(l)}
              </button>
            ))}
          </div>
        )}
      </Group>

      <Group title="Izgled titla" footer="Vrijedi za VLC player i ugrađeni player.">
        <Row label="Veličina" stack>
          <Slider value={s.subSize} min={60} max={200} step={10} onChange={(subSize) => set({ subSize })} format={(v) => `${v} %`} />
        </Row>
        <Row label="Boja" stack>
          <Swatches value={s.subColor} options={SUB_COLORS} onChange={(subColor) => set({ subColor })} />
        </Row>
        <Row label="Tamna pozadina" stack>
          <Slider value={s.subBg} min={0} max={100} step={10} onChange={(subBg) => set({ subBg })} format={(v) => (v ? `${v} %` : "Bez")} />
        </Row>
        <Row label="Obrub slova">
          <Toggle checked={s.subOutline} onChange={(subOutline) => set({ subOutline })} />
        </Row>
        <Row label="Podebljano">
          <Toggle checked={s.subBold} onChange={(subBold) => set({ subBold })} />
        </Row>
      </Group>
    </>
  );
}

// ---------- Zvuk ----------
function Audio({ s, set }: P) {
  return (
    <Group title="Željeni zvučni zapis" footer="Ako video ima više zvučnih zapisa, VLC player automatski odabire ovaj. Tijekom gledanja ga možeš promijeniti gumbom „Zvuk”.">
      <Choice
        value={s.audioLang}
        onChange={(audioLang) => set({ audioLang })}
        options={[
          { value: "zh", label: "Mandarinski (originalni)" },
          { value: "yue", label: "Kantonski" },
          { value: "en", label: "Engleski (sinkronizacija)" },
          { value: "any", label: "Kako je u datoteci" },
        ]}
      />
    </Group>
  );
}

// ---------- Izgled ----------
function Looks({ s, set }: P) {
  const toggleRow = (t: string, on: boolean) => set({ hiddenRows: on ? s.hiddenRows.filter((x) => x !== t) : [...s.hiddenRows, t] });
  return (
    <>
      <Group title="Boja naglaska">
        <div className="px-4 py-4">
          <Swatches value={s.accent} options={ACCENTS} onChange={(accent) => set({ accent })} />
        </div>
      </Group>
      <Group title="Osjećaj">
        <Row label="Haptika" desc="Lagana vibracija na dodir (iOS aplikacija)">
          <Toggle checked={s.haptics} onChange={(haptics) => set({ haptics })} />
        </Row>
      </Group>
      <Group title="Opisi serija" footer="Ako hrvatski prijevod ne postoji, koristi se bosanski, srpski pa engleski.">
        <Row label="Jezik opisa">
          <Segmented value={s.descLang} onChange={(descLang) => set({ descLang })} options={[{ value: "hr", label: "Hrvatski" }, { value: "en", label: "Engleski" }]} />
        </Row>
      </Group>
      <Group title="Početna">
        <Row label="Trailer na velikoj slici" desc="Tihi trailer s YouTubea nakon 2–3 sekunde">
          <Toggle checked={s.heroTrailer} onChange={(heroTrailer) => set({ heroTrailer })} />
        </Row>
        <Row label="Automatsko listanje velikih slika">
          <Toggle checked={s.heroAutoplay} onChange={(heroAutoplay) => set({ heroAutoplay })} />
        </Row>
        <Row label="Nastavi gledati">
          <Toggle checked={s.cwShow} onChange={(cwShow) => set({ cwShow })} />
        </Row>
        {HOME_ROW_TITLES.map((t) => (
          <Row key={t} label={t}>
            <Toggle checked={!s.hiddenRows.includes(t)} onChange={(on) => toggleRow(t, on)} />
          </Row>
        ))}
      </Group>
    </>
  );
}

// ---------- Simkl ----------
function Simkl() {
  const [st, setSt] = useState<SimklState>({ client: "", connected: false, busy: false, pending: 0 });
  const [client, setClient] = useState("");
  const [login, setLogin] = useState<Login | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const f = () => setSt(simklState());
    f();
    setClient(simklState().client);
    return onSimklChange(f);
  }, []);
  useEffect(() => () => login?.cancel(), [login]);

  const begin = async () => {
    setMsg(null);
    setSimklClient(client);
    try {
      const l = await startLogin();
      setLogin(l);
      l.done.then(() => { setLogin(null); setMsg("Spojeno. Povlačim tvoju listu sa Simkla…"); }).catch((e) => { setLogin(null); setMsg((e as Error).message); });
    } catch (e) { setMsg((e as Error).message); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(login!.code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} };
  const ago = (t?: number) => {
    if (!t) return "još nije";
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? "upravo sada" : m < 60 ? `prije ${m} min` : new Date(t).toLocaleString("hr-HR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  if (st.connected) return (
    <>
      <Group title="Stanje" footer="Šalje se: pogledane epizode, status (Gledam, Želim gledati, Pogledano, Na čekanju, Odustao) i ocjena. Sa Simkla dolaze statusi, ocjene i broj pogledanih epizoda. Brisanje se nikad ne šalje, pa aplikacija ne može obrisati tvoju povijest na Simklu.">
        <Row label={st.busy ? "Sinkroniziram…" : st.error ? "Greška" : st.user ? `Spojeno: ${st.user}` : "Spojeno"} desc={st.error ?? `Zadnja sinkronizacija: ${ago(st.at)}${st.pending ? ` · čeka ${st.pending}` : ""}`}>
          <span className={`block h-3 w-3 rounded-full ${st.busy ? "animate-pulse bg-sky-400" : st.error ? "bg-red-500" : "bg-[#34c759]"}`} />
        </Row>
        <Button onClick={() => { void syncSimkl({ force: true }); }}>Sinkroniziraj sada</Button>
        <a href="https://simkl.com/" target="_blank" rel="noreferrer" className="flex items-center justify-between px-4 py-3.5 font-medium text-accent-soft">Otvori Simkl <span>↗</span></a>
        <Button danger onClick={() => { if (confirm("Odspojiti Simkl? Podaci na uređaju i na Simklu ostaju.")) disconnectSimkl(); }}>Odspoji Simkl</Button>
      </Group>
      {msg && <p className="mt-3 px-4 text-sm text-fg/70">{msg}</p>}
    </>
  );

  return (
    <>
      {login ? (
        <Group title="Potvrdi na Simklu" footer="Aplikacija čeka potvrdu i sama nastavlja. Kod vrijedi nekoliko minuta.">
          <div className="px-4 py-5 text-center">
            <p className="text-[13px] text-muted">Tvoj kod</p>
            <button onClick={copy} className="mt-1 font-mono text-4xl font-black tracking-[.2em] active:scale-95">{login.code}</button>
            <p className="mt-1 h-4 text-[12px] text-muted">{copied ? "Kopirano" : "Dodirni za kopiranje"}</p>
            <a href={login.url} target="_blank" rel="noreferrer" className="mt-4 inline-block rounded-full bg-fg px-6 py-3 font-bold text-bg">Otvori simkl.com ↗</a>
            <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted"><span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" /> Čekam potvrdu…</p>
          </div>
          <Button onClick={() => { login.cancel(); setLogin(null); }}>Odustani</Button>
        </Group>
      ) : (
        <Group title="Spajanje" footer="Client ID je oznaka tvoje Simkl aplikacije i ostaje samo na ovom uređaju. Prijava se potvrđuje na simkl.com, pa lozinku nikad ne upisuješ u aplikaciju.">
          <Row label="1. Napravi Simkl aplikaciju" desc="Simkl → Settings → Developer → „Create new app”. Ime npr. LotusTV; za Redirect URI upiši https://localhost (ne koristi se). Kopiraj „Client ID”." stack>
            <a href="https://simkl.com/settings/developer/" target="_blank" rel="noreferrer" className="inline-block rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">Otvori Simkl ↗</a>
          </Row>
          <Row label="2. Upiši Client ID i prijavi se" desc="Dobit ćeš kratki kod koji potvrdiš na simkl.com." stack>
            <div className="flex gap-2">
              <input
                value={client}
                onChange={(e) => setClient(e.target.value)}
                placeholder="Client ID"
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="min-w-0 flex-1 rounded-xl bg-black/40 px-3 py-2.5 text-[15px] outline-none ring-1 ring-white/10 focus:ring-accent"
              />
              <button disabled={!client.trim()} onClick={begin} className="rounded-xl bg-fg px-4 font-bold text-bg disabled:opacity-40">Prijava</button>
            </div>
          </Row>
        </Group>
      )}
      {msg && <p className="mt-3 px-4 text-sm text-fg/70">{msg}</p>}
    </>
  );
}

// ---------- Nastavi gledati / povijest ----------
function History({ s, set }: P) {
  const [all, setAll] = useState<Record<string, ProgressEntry>>({});
  useEffect(() => {
    const load = () => setAll(readProgress());
    load();
    return onProgressChange(load);
  }, []);
  const series = useMemo(() => {
    const m = new Map<string, { name: string; type: string; metaId: string; poster?: string; eps: ProgressEntry[]; last: number }>();
    for (const e of Object.values(all)) {
      const g = m.get(e.metaId) ?? { name: e.name, type: e.type, metaId: e.metaId, poster: e.poster, eps: [], last: 0 };
      g.eps.push(e);
      g.last = Math.max(g.last, e.updatedAt);
      m.set(e.metaId, g);
    }
    return [...m.values()].sort((a, b) => b.last - a.last);
  }, [all]);

  return (
    <>
      <Group title="Nastavi gledati">
        <Row label="Prikaži na početnoj">
          <Toggle checked={s.cwShow} onChange={(cwShow) => set({ cwShow })} />
        </Row>
        <Row label="Prikaži sljedeću epizodu" desc="Kad pogledaš epizodu, umjesto nje se pojavi sljedeća">
          <Toggle checked={s.cwShowNext} onChange={(cwShowNext) => set({ cwShowNext })} />
        </Row>
        <Row label="Epizoda je pogledana nakon" stack>
          <Slider value={s.cwWatchedAt} min={75} max={99} step={1} onChange={(cwWatchedAt) => set({ cwWatchedAt })} format={(v) => `${v} %`} />
        </Row>
        <Row label="Najviše serija u redu" stack>
          <Segmented value={s.cwMax} onChange={(cwMax) => set({ cwMax })} options={[5, 10, 20, 50].map((v) => ({ value: v, label: String(v) }))} />
        </Row>
      </Group>

      <Group title={`Povijest (${series.length})`} footer="Pogledane epizode dobivaju kvačicu na stranici serije.">
        {series.length === 0 && <p className="px-4 py-4 text-sm text-muted">Još ništa nisi gledao.</p>}
        {series.map((g) => {
          const watched = g.eps.filter((e) => isWatched(e)).length;
          return (
            <div key={g.metaId} className="flex items-center gap-3 border-b border-white/5 px-4 py-3 last:border-0">
              {g.poster ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={g.poster} alt="" className="h-10 w-16 shrink-0 rounded-md object-cover" />
              ) : (
                <span className="h-10 w-16 shrink-0 rounded-md bg-surface-2" />
              )}
              <Link href={titleHref(g.type, g.metaId)} className="min-w-0 flex-1">
                <p className="truncate font-medium">{g.name}</p>
                <p className="text-xs text-muted">
                  {watched} pogledano · {g.eps.length - watched} započeto · {new Date(g.last).toLocaleDateString("hr-HR")}
                </p>
              </Link>
              <button onClick={() => confirm(`Obrisati povijest za „${g.name}”?`) && removeSeries(g.metaId)} className="rounded-lg px-2 py-1 text-accent-soft hover:bg-white/10" aria-label="Obriši">✕</button>
            </div>
          );
        })}
        {series.length > 0 && <Button danger onClick={() => confirm("Obrisati cijelu povijest gledanja?") && clearProgress()}>Obriši cijelu povijest</Button>}
      </Group>
    </>
  );
}

// ---------- Obavijesti ----------
function Notifications({ s, set }: P) {
  const [msg, setMsg] = useState<string | null>(null);
  const native = typeof window !== "undefined" && canNotify();
  return (
    <>
      <Group
        title="Nove epizode"
        footer="Prate se serije koje si gledao u zadnja 4 mjeseca i one u Mojoj listi. Obavijest za epizodu koja tek izlazi zakaže se unaprijed, pa stigne i kad je aplikacija zatvorena."
      >
        <Row label="Javi kad izađe nova epizoda">
          <Toggle checked={s.notifyNew} onChange={(notifyNew) => { set({ notifyNew }); if (notifyNew) notifyPermission(true); }} />
        </Row>
        <Row label="Vrijeme obavijesti na dan izlaska" stack>
          <Segmented value={s.notifyHour} onChange={(notifyHour) => set({ notifyHour })} options={[10, 14, 18, 21].map((v) => ({ value: v, label: `${v}:00` }))} />
        </Row>
      </Group>
      {native ? (
        <Group>
          <Button onClick={async () => setMsg((await testNotification()) ? "✓ Probna obavijest stiže za 3 sekunde" : "Obavijesti nisu dopuštene: iPhone Postavke → LotusTV → Obavijesti")}>Pošalji probnu obavijest</Button>
          <Button onClick={async () => { const r = await checkNewEpisodes(true); setMsg(`✓ Provjereno: ${r.fresh} novih, ${r.scheduled} zakazanih obavijesti`); }}>Provjeri sada</Button>
        </Group>
      ) : (
        <p className="mt-6 px-4 text-sm text-muted">Obavijesti rade u iOS aplikaciji.</p>
      )}
      {msg && <p className="mt-3 px-4 text-sm text-green-400">{msg}</p>}
      <p className="mt-6 px-4 text-xs leading-relaxed text-muted">Raspored novih epizoda vidiš u Biblioteci („Nove epizode” i „Uskoro izlazi”).</p>
    </>
  );
}

// ---------- Sinkronizacija ----------
function Sync() {
  const [st, setSt] = useState<SyncState>({ connected: false, busy: false });
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    const f = () => setSt(syncState());
    f();
    return onSyncChange(f);
  }, []);
  const connect = async () => {
    setWorking(true); setMsg(null);
    try { await connectSync(token); setToken(""); setMsg("Spojeno. Isti token upiši na ostalim uređajima."); }
    catch (e) { setMsg((e as Error).message); }
    finally { setWorking(false); }
  };
  const ago = (t?: number) => {
    if (!t) return "još nije";
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? "upravo sada" : m < 60 ? `prije ${m} min` : new Date(t).toLocaleString("hr-HR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  return (
    <>
      {st.connected ? (
        <Group title="Stanje" footer="Sinkronizira se samo: Nastavi gledati, Moja lista, statusi i ocjene, i postavke po seriji (titl, uvod, odjavna špica). TMDB ključ i addoni (debrid) se NE šalju.">
          <Row label={st.busy ? "Sinkroniziram…" : st.error ? "Greška" : "Spojeno"} desc={st.error ?? `Zadnja sinkronizacija: ${ago(st.at)}`}>
            <span className={`block h-3 w-3 rounded-full ${st.busy ? "animate-pulse bg-sky-400" : st.error ? "bg-red-500" : "bg-[#34c759]"}`} />
          </Row>
          <Button onClick={() => { void syncNow(); }}>Sinkroniziraj sada</Button>
          <Button danger onClick={() => { if (confirm("Odspojiti ovaj uređaj? Podaci na uređaju ostaju.")) disconnectSync(); }}>Odspoji ovaj uređaj</Button>
        </Group>
      ) : (
        <>
          <Group title="Kako radi" footer="Podaci se spremaju u tajni (secret) Gist na tvom GitHub računu: nije javno izlistan i ne pojavljuje se na profilu. Token ostaje samo na ovom uređaju.">
            <Row label="1. Napravi token" desc="GitHub → Settings → Developer settings → Fine-grained token, dozvola „Gists: Read and write”. (Ili classic token s ovlasti „gist”.)" stack>
              <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer" className="inline-block rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">Otvori GitHub ↗</a>
            </Row>
            <Row label="2. Upiši token" desc="Isti token upiši na iPhoneu, iPadu i Macu." stack>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="github_pat_… ili ghp_…"
                  autoComplete="off"
                  className="min-w-0 flex-1 rounded-xl bg-black/40 px-3 py-2.5 text-[15px] outline-none ring-1 ring-white/10 focus:ring-accent"
                />
                <button disabled={!token.trim() || working} onClick={connect} className="rounded-xl bg-fg px-4 font-bold text-bg disabled:opacity-40">
                  {working ? "…" : "Spoji"}
                </button>
              </div>
            </Row>
          </Group>
        </>
      )}
      {msg && <p className="mt-3 px-4 text-sm text-fg/70">{msg}</p>}
    </>
  );
}

// ---------- Podaci ----------
function Data() {
  const [msg, setMsg] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [importing, setImporting] = useState(false);

  async function doExport() {
    const json = exportData();
    const file = new File([json], backupFileName(), { type: "application/json" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "LotusTV kopija" });
        return setMsg("✓ Kopija podijeljena");
      }
    } catch { /* korisnik odustao */ }
    try {
      await navigator.clipboard.writeText(json);
      setMsg("✓ Kopija je u međuspremniku. Zalijepi je u Bilješke ili Datoteke.");
    } catch {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setMsg("✓ Kopija preuzeta");
    }
  }

  function doImport(json: string) {
    const data = parseBackup(json);
    if (!data) return setMsg("Ovo nije ispravna LotusTV kopija.");
    if (!confirm("Uvesti kopiju? Trenutne postavke, addoni i povijest bit će zamijenjeni.")) return;
    applyBackup(data);
    restartApp();
  }

  function wipe(keys: string[] | "all", question: string) {
    if (!confirm(question)) return;
    wipeData(keys);
    restartApp();
  }

  return (
    <>
      <Group title="Sigurnosna kopija" footer="Kopija sadrži postavke, addone (s tvojim ključevima!), TMDB ključ, moju listu i povijest. Ne dijeli je s drugima.">
        <Button onClick={doExport}>Izvezi kopiju</Button>
        <Button onClick={() => setImporting((v) => !v)}>Uvezi kopiju…</Button>
        {importing && (
          <div className="space-y-2 px-4 pb-4">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Zalijepi sadržaj kopije…"
              rows={4}
              className="w-full rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-xs outline-none focus:border-accent/70"
            />
            <div className="flex gap-2">
              <button onClick={() => doImport(text)} disabled={!text.trim()} className="rounded-full bg-fg px-5 py-2 text-sm font-bold text-bg disabled:opacity-40">Uvezi</button>
              <label className="cursor-pointer rounded-full bg-white/10 px-5 py-2 text-sm">
                Iz datoteke
                <input type="file" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) doImport(await f.text()); }} />
              </label>
            </div>
          </div>
        )}
      </Group>
      {msg && <p className="mt-3 px-4 text-sm text-green-400">{msg}</p>}

      <Group title="Brisanje">
        <Button onClick={() => { resetSettings(); setMsg("✓ Postavke vraćene na zadano"); }}>Vrati postavke na zadano</Button>
        <Button onClick={() => wipe(["lotus:subLang", "lotus:binge"], "Zaboraviti zadnji odabrani jezik titla i izvor?")}>Zaboravi zadnji titl i izvor</Button>
        <Button danger onClick={() => wipe(["lotus:mylist"], "Isprazniti Moju listu?")}>Isprazni Moju listu</Button>
        <Button danger onClick={() => wipe("all", "Obrisati SVE podatke aplikacije (ključeve, addone, povijest, listu)?")}>Obriši sve podatke</Button>
      </Group>
    </>
  );
}

// ---------- O aplikaciji ----------
function About() {
  const [info, setInfo] = useState<{ native: boolean; tmdb: boolean; addons: number; enabled: number; progress: number; list: number } | null>(null);
  useEffect(() => {
    const addons = getAddons();
    let list = 0;
    try { list = JSON.parse(localStorage.getItem("lotus:mylist") ?? "[]").length; } catch {}
    setInfo({ native: hasNativePlayer(), tmdb: hasTmdb(), addons: addons.length, enabled: addons.filter((a) => a.enabled).length, progress: Object.keys(readProgress()).length, list });
  }, []);
  const build = process.env.NEXT_PUBLIC_BUILD ?? "lokalna";
  return (
    <>
      <Group>
        <Row label="LotusTV">{<span className="text-sm text-muted">verzija {build}</span>}</Row>
        <Row label="Platforma">{<span className="text-sm text-muted">{info?.native ? "iOS aplikacija" : "Preglednik"}</span>}</Row>
        <Row label="VLC player">{<span className={`text-sm ${info?.native ? "text-green-400" : "text-muted"}`}>{info?.native ? "✓ dostupan" : "samo u iOS aplikaciji"}</span>}</Row>
        <Row label="TMDB">{<span className={`text-sm ${info?.tmdb ? "text-green-400" : "text-accent-soft"}`}>{info?.tmdb ? "✓ povezan" : "nema ključa"}</span>}</Row>
        <Row label="Addoni">{<span className="text-sm text-muted">{info?.enabled ?? 0} uključeno od {info?.addons ?? 0}</span>}</Row>
        <Row label="Povijest">{<span className="text-sm text-muted">{info?.progress ?? 0} epizoda</span>}</Row>
        <Row label="Moja lista">{<span className="text-sm text-muted">{info?.list ?? 0} naslova</span>}</Row>
      </Group>
      <p className="mt-6 px-4 text-xs leading-relaxed text-muted">
        Sve (ključevi, addoni, povijest) sprema se samo na ovom uređaju. Zadane vrijednosti: {Object.keys(DEFAULT_SETTINGS).length} postavki.
      </p>
    </>
  );
}
