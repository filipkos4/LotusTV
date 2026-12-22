"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AddonResult, Stream, Subtitle } from "@/lib/addons/types";
import { pickBest, playKind, quality, sortStreams } from "@/lib/streams";
import { getSeriesPrefs, setSeriesPrefs } from "@/lib/seriesPrefs";
import { tap } from "@/lib/haptics";
import { hasNativePlayer, playerWarning } from "@/lib/native";
import { getSettings, useSettings } from "@/lib/settings";
import { isWatched, readProgress, saveProgress } from "@/lib/progress";
import { Player } from "@/components/Player";
import { watchHref } from "@/lib/mappers";
import { forgetStreams, getStreams, getSubtitles } from "@/lib/addons/api";
import { nearEnd, prepareEpisode } from "@/lib/prefetch";
import { useNativeScreen, type ScreenAction } from "@/lib/nativeScreen";
import { previousIs } from "@/lib/navTrail";
import { goesNative, launchStream, resumeTime, usesInfuse } from "@/lib/launch";

export interface WatchProps {
  type: string;
  metaId: string;
  videoId: string;
  name: string;
  poster?: string;
  seriesPoster?: string;
  background?: string;
  logo?: string;
  label?: string;
  episodeTitle?: string;
  backHref: string;
  next?: { videoId: string; label: string };
  episodes?: { videoId: string; label: string; title: string; still?: string }[];
  pause?: { overview?: string; meta: string; cast: { name: string; role: string; photo?: string }[] };
  /** trajanje epizode u sekundama (TMDB) */
  runtime?: number;
  /** došao s "▶ Pusti": odmah pokreni najbolji izvor */
  auto?: boolean;
}

type Entry = { stream: Stream; addon: string; key: string };

function clock(t: number) {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = Math.floor(t % 60);
  const mm = String(m).padStart(h ? 2 : 1, "0"), ss = String(sec).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function fmtBytes(b: number) {
  const gb = b / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`;
}

export function WatchClient(p: WatchProps) {
  const router = useRouter();
  const [groups, setGroups] = useState<AddonResult<Stream>[] | null>(null);
  const [selected, setSelected] = useState<Entry | null>(null);
  const [subs, setSubs] = useState<Subtitle[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [reload, setReload] = useState(0);
  const [nativeEntry, setNativeEntry] = useState<Entry | null>(null);
  const [native, setNative] = useState(false);
  const autoChosen = useRef(false);
  const [settings] = useSettings();

  useEffect(() => setNative(hasNativePlayer()), []);
  // napredak epizoda se mijenja tek kad se player zatvori
  const [epTick, setEpTick] = useState(0);

  // 1) dohvati izvore iz svih addona
  useEffect(() => {
    setGroups(null);
    setSelected(null);
    setNativeEntry(null);
    autoChosen.current = false;
    getStreams(p.type, p.videoId).then(setGroups).catch(() => setGroups([]));
  }, [p.type, p.videoId, reload]);

  // sljedeća epizoda: pred kraj ove pripremi podatke, izvore i titlove, pa krene odmah
  // (ranije bi izvori zastarjeli prije kraja epizode, a i nepotrebno troši mrežu)
  const nextPrepared = useRef(false);

  const entries: Entry[] = useMemo(
    () =>
      sortStreams(
        (groups ?? []).flatMap((g) => g.items.map((s, i) => ({ stream: s, addon: g.addon, key: `${g.addonId}#${i}` }))),
      ),
    [groups],
  );


  // 3) titlovi: addoni + titlovi iz samog streama (s imenom datoteke za bolje podudaranje)
  useEffect(() => {
    // trebaju samo ugrađenom playeru, tek kad je izvor odabran (VLC ih traži sam)
    if (!selected) return void setSubs([]);
    const extra: Record<string, string> = {};
    const bh = selected?.stream.behaviorHints;
    if (bh?.filename) extra.filename = bh.filename;
    if (bh?.videoSize) extra.videoSize = String(bh.videoSize);
    getSubtitles(p.type, p.videoId, extra)
      .then((g: AddonResult<Subtitle>[]) => {
        const fromAddons = Array.isArray(g) ? g.flatMap((x) => x.items) : [];
        setSubs([...(selected?.stream.subtitles ?? []), ...fromAddons]);
      })
      .catch(() => setSubs(selected?.stream.subtitles ?? []));
  }, [p.type, p.videoId, selected]);

  /** iOS aplikacija: pusti u VLC-u ili Infuseu (lib/launch.ts) */
  const launchNative = useCallback(
    async (e: Entry) => {
      if (!e.stream.url) return;
      setSelected(null);
      setNativeEntry(e);
      await launchStream({ ...p, backdrop: p.poster }, e.stream);
    },
    [p],
  );

  const choose = useCallback(
    (e: Entry) => {
      const kind = playKind(e.stream);
      if (kind === "external") return void window.open(e.stream.externalUrl, "_blank", "noopener");
      if (kind === "torrent") return;
      tap();
      if (kind === "direct") setSeriesPrefs(p.metaId, { addon: e.addon, quality: quality(e.stream), bingeGroup: e.stream.behaviorHints?.bingeGroup });
      if (kind === "direct" && goesNative(e.stream)) return void launchNative(e);
      setNativeEntry(null);
      setSelected(e);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [launchNative, p.metaId],
  );

  // 2) "▶ Pusti jednim dodirom": odmah najbolji izvor (isti addon/kvaliteta kao zadnji put za ovu seriju)
  const wantsAuto = !!p.auto || settings.autoPickSource;
  useEffect(() => {
    if (!entries.length || autoChosen.current || !wantsAuto) return;
    const best = pickBest(entries, getSeriesPrefs(p.metaId), getSettings().preferredQuality);
    if (best) {
      autoChosen.current = true;
      choose(best);
      // "auto=1" vrijedi samo jednom: povratak na ovu stranicu (natrag/naprijed) ne pokreće epizodu sam
      if (p.auto) {
        const u = new URL(window.location.href);
        u.searchParams.delete("auto");
        window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
      }
    }
  }, [entries, choose, wantsAuto, p.metaId, p.auto]);

  // selected: pozicija se čita kad se player otvori (i drugi put za istu epizodu)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const startAt = useMemo(() => resumeTime(p.videoId), [p.videoId, selected]);

  const onProgress = useCallback(
    (time: number, duration: number) => {
      saveProgress({
        videoId: p.videoId, metaId: p.metaId, type: p.type, name: p.name, poster: p.poster, seriesPoster: p.seriesPoster,
        label: p.label, episodeTitle: p.episodeTitle, next: p.next, time, duration, updatedAt: Date.now(),
      });
      if (p.next && !nextPrepared.current && nearEnd(time, duration)) {
        nextPrepared.current = true;
        void prepareEpisode(p.type, p.metaId, p.next.videoId);
      }
    },
    [p.videoId, p.metaId, p.type, p.name, p.poster, p.seriesPoster, p.label, p.episodeTitle, p.next],
  );

  const onEnded = useCallback(() => {
    if (p.next) router.push(watchHref(p.type, p.metaId, p.next.videoId, true));
  }, [p.next, p.type, p.metaId, router]);

  // player (VLC ili Infuse) zatvoren: osvježi napredak; druga epizoda iz playera: prikaži nju
  useEffect(() => {
    const closed = () => setEpTick((n) => n + 1);
    const episode = (e: Event) => {
      const d = (e as CustomEvent<{ metaId: string; videoId: string }>).detail;
      if (d.metaId === p.metaId && d.videoId !== p.videoId) router.replace(watchHref(p.type, p.metaId, d.videoId));
    };
    window.addEventListener("lotus:player-closed", closed);
    window.addEventListener("lotus:episode", episode);
    return () => { window.removeEventListener("lotus:player-closed", closed); window.removeEventListener("lotus:episode", episode); };
  }, [p.type, p.metaId, p.videoId, router]);

  const visible = settings.hideUnplayable ? entries.filter((e) => ["direct", "youtube"].includes(playKind(e.stream))) : entries;
  const filtered = visible.filter((e) => filter === "all" || e.addon === filter);
  const addons = [...new Set(visible.map((e) => e.addon))];
  const failed = (groups ?? []).filter((g) => g.error);
  const best = useMemo(() => (entries.length ? pickBest(entries, getSeriesPrefs(p.metaId), getSettings().preferredQuality) : null), [entries, p.metaId]);
  const shown = best && filtered.includes(best) ? [best, ...filtered.filter((e) => e !== best)] : filtered;
  const searching = groups === null || (wantsAuto && !autoChosen.current && !!best);
  const epTitle = p.episodeTitle && p.episodeTitle !== p.name ? p.episodeTitle : undefined;
  const sub = [p.label, epTitle].filter(Boolean);
  // epTick: nova pozicija nakon povratka iz playera
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const resumeAt = useMemo(() => resumeTime(p.videoId), [p.videoId, epTick]);
  const refresh = () => { tap(); forgetStreams(p.type, p.videoId); setFilter("all"); setReload((n) => n + 1); };
  // po addonu (kao u Stremiju), addon s najboljim izvorom prvi
  const grouped = [...shown.reduce((m, e) => m.set(e.addon, [...(m.get(e.addon) ?? []), e]), new Map<string, Entry[]>())];
  // izvore crta nativni (SwiftUI) ekran; ugrađeni player (web) i dalje je ovdje
  const episodes = useMemo(() => {
    if (!native || !p.episodes || p.episodes.length < 2) return [];
    const all = readProgress();
    return p.episodes.map((x) => {
      const e = all[x.videoId];
      return {
        id: x.videoId, label: x.label, title: /^Epizoda \d+$/.test(x.title) ? null : x.title, still: x.still ?? null,
        current: x.videoId === p.videoId, done: e ? isWatched(e) : false, progress: e?.duration ? Math.min(1, e.time / e.duration) : 0,
      };
    });
    // epTick: ponovno pročitaj napredak kad se player zatvori
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native, p.episodes, p.videoId, epTick]);
  const watchState = native && !selected ? {
    title: p.name,
    label: p.label ?? null,
    episodeTitle: epTitle ?? null,
    backdrop: p.background ?? p.poster ?? p.seriesPoster ?? null,
    poster: p.poster ?? p.seriesPoster ?? null,
    logo: p.logo ?? null,
    next: p.next?.label ?? null,
    status: nativeEntry ? { kind: "continue", text: "Nastavi gledati", sub: usesInfuse() ? "Otvoreno u Infuseu" : "Reproducira se u VLC-u" }
      : searching ? { kind: "searching", text: groups === null ? (wantsAuto ? "Pokrećem najbolji izvor…" : "Tražim izvore…") : "Pokrećem…", sub: null }
      : best && resumeAt > 0 ? { kind: "resume", text: `Nastavi od ${clock(resumeAt)}`, sub: null } : null,
    filters: ["all", ...addons].map((a) => ({ id: a, label: a === "all" ? "Sve" : a })),
    filter,
    loading: groups === null,
    groups: grouped.map(([addon, list]) => ({
      addon,
      items: list.map((e) => {
        const kind = playKind(e.stream);
        const vlc = kind === "direct" && goesNative(e.stream);
        const bytes = e.stream.behaviorHints?.videoSize;
        return {
          key: e.key,
          name: (e.stream.name ?? e.addon).trim(),
          body: (e.stream.description ?? e.stream.title ?? "").trim(),
          size: bytes ? fmtBytes(bytes) : null,
          tags: [vlc && (usesInfuse() ? "Infuse" : "VLC"), kind === "youtube" && "YouTube", kind === "external" && "Vanjska stranica", kind === "torrent" && "Torrent bez debrida"].filter(Boolean),
          best: best?.key === e.key,
          active: nativeEntry?.key === e.key,
          disabled: kind === "torrent",
          warn: !vlc && kind === "direct" ? playerWarning(e.stream) : null,
        };
      }),
    })),
    empty: Boolean(groups && !visible.length),
    failed: failed.length ? `Nisu odgovorili: ${failed.map((f) => `${f.addon} (${f.error})`).join(", ")}` : null,
    episodes,
    accent: settings.accent,
  } : null;
  const backAt = useRef(0);
  const onWatchAction = ({ name, value, key }: ScreenAction) => {
    switch (name) {
      case "back":
        // dvostruki dodir ne smije otvoriti dvije stranice
        if (Date.now() - backAt.current < 1200) return;
        backAt.current = Date.now();
        // došli smo sa serije: vrati se na nju (ne dodaj je ponovno u povijest)
        if (previousIs(p.backHref)) router.back(); else router.push(p.backHref);
        break;
      case "play": { const e = entries.find((x) => x.key === key); if (e) choose(e); break; }
      case "refresh": refresh(); break;
      case "filter": if (value) setFilter(value); break;
      case "continue": if (nativeEntry) void launchNative(nativeEntry); break;
      case "resume": if (best) choose(best); break;
      case "next": if (p.next) router.push(watchHref(p.type, p.metaId, p.next.videoId, true)); break;
      case "episode": if (value) router.push(watchHref(p.type, p.metaId, value)); break;
      case "addons": router.push("/settings/?c=izvori"); break;
    }
  };
  useNativeScreen("LotusWatch", watchState, onWatchAction);

  if (!selected) return <div className="min-h-svh" />;
  // zatvori ugrađeni player: natrag na nativni popis izvora
  const closePlayer = () => { tap(); setSelected(null); setEpTick((n) => n + 1); };
  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-12 pt-[calc(env(safe-area-inset-top)+0.75rem)] md:px-10 md:pt-[calc(env(safe-area-inset-top)+1.5rem)]">
      <div className="mb-3 flex items-center gap-3">
        <button onClick={closePlayer} aria-label="Natrag na izvore" className="glass-lite flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-90">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
        </button>
        <div className="min-w-0">
          <p className="line-clamp-1 text-[17px] font-extrabold leading-tight">{p.name}</p>
          {sub.length > 0 && <p className="line-clamp-1 text-[13px] font-semibold text-muted">{sub.join(" · ")}</p>}
        </div>
      </div>
      <Player
        key={selected.key}
        stream={selected.stream}
        subtitles={subs}
        title={`${p.name}${p.label ? ` ${p.label}` : ""}`}
        startAt={startAt}
        onProgress={onProgress}
        onEnded={onEnded}
        onNativePlay={native && selected.stream.url ? () => launchNative(selected) : undefined}
        nextLabel={p.next?.label}
        metaId={p.metaId}
      />
    </div>
  );
}
