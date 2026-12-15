"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AddonResult, Stream, Subtitle } from "@/lib/addons/types";
import { browserWarning, labelSubtitles, pickBest, pickSubtitle, playKind, quality, setSubPref, sortStreams } from "@/lib/streams";
import { forgetIntro, getSeriesPrefs, setSeriesPrefs } from "@/lib/seriesPrefs";
import { tap } from "@/lib/haptics";
import { hasNativePlayer, needsVlc, setPlayerOpen, VlcPlayer, vlcPrefs } from "@/lib/native";
import { getSettings, useSettings } from "@/lib/settings";
import { isWatched, readProgress, saveProgress } from "@/lib/progress";
import { Player } from "@/components/Player";
import { watchHref } from "@/lib/mappers";
import { forgetStreams, getStreams, getSubtitles } from "@/lib/addons/api";
import { nearEnd, prepareEpisode } from "@/lib/prefetch";
import { streamInfo, type StreamInfo } from "@/lib/streamInfo";
import { FadeImg } from "@/components/FadeImg";
import { useNativeScreen, type ScreenAction } from "@/lib/nativeScreen";
import { previousIs } from "@/lib/navTrail";
import { infuseLink } from "@/lib/infuse";

interface Props {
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

/** Ide li izvor u VLC ili Infuse (ovisno o Postavke → Reprodukcija → Player) */
function goesToVlc(stream: Stream) {
  if (!hasNativePlayer()) return false;
  const mode = getSettings().player;
  return mode === "vlc" || mode === "infuse" || (mode === "auto" && needsVlc(stream));
}
const usesInfuse = () => hasNativePlayer() && getSettings().player === "infuse";

/** Odakle krenuti: zadnja pozicija (ako je uključeno i epizoda nije pogledana) */
function resumeTime(videoId: string) {
  if (getSettings().resume !== "auto") return 0;
  const e = readProgress()[videoId];
  if (!e || !e.duration || e.time / e.duration > getSettings().cwWatchedAt / 100) return 0;
  return e.time;
}


export function WatchClient(p: Props) {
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

  /** iOS aplikacija: pusti u nativnom VLC playeru (MKV, DTS, ugrađeni titlovi…) */
  const launchNative = useCallback(
    async (e: Entry) => {
      if (!e.stream.url) return;
      setSelected(null);
      setNativeEntry(e);
      const extra: Record<string, string> = {};
      const bh = e.stream.behaviorHints;
      if (bh?.filename) extra.filename = bh.filename;
      if (bh?.videoSize) extra.videoSize = String(bh.videoSize);
      const fromAddons = await getSubtitles(p.type, p.videoId, extra).then((g) => g.flatMap((x) => x.items)).catch(() => []);
      const labeled = labelSubtitles([...(e.stream.subtitles ?? []), ...fromAddons]).slice(0, 40);
      const sp = getSeriesPrefs(p.metaId);
      const pick = pickSubtitle(labeled, sp.subLang);
      if (usesInfuse()) {
        // Infuse: vanjska aplikacija; poziciju javi natrag kad se zatvori (lib/infuse.ts)
        window.location.href = infuseLink({
          url: e.stream.url,
          sub: pick?.url,
          position: resumeTime(p.videoId),
          filename: bh?.filename,
          entry: {
            url: e.stream.url, videoId: p.videoId, metaId: p.metaId, type: p.type, name: p.name, poster: p.poster, seriesPoster: p.seriesPoster,
            label: p.label, episodeTitle: p.episodeTitle, next: p.next, duration: readProgress()[p.videoId]?.duration || p.runtime || 0,
          },
        });
        return;
      }
      const all = readProgress();
      setPlayerOpen(true);
      try {
        await VlcPlayer.play({
          url: e.stream.url,
          title: p.name,
          subtitle: [p.label, p.episodeTitle].filter(Boolean).join(" · "),
          startTime: resumeTime(p.videoId),
          subtitles: labeled.map(({ url, lang, label }) => ({ url, lang, label })),
          selectedSubtitle: pick ? labeled.indexOf(pick) : undefined,
          nextLabel: p.next?.label,
          prefs: vlcPrefs(getSettings()),
          series: { introStart: sp.introStart, introEnd: sp.introEnd, subDelayMs: sp.subDelayMs, audioName: sp.audioName, outroFromEnd: sp.outroFromEnd },
          artwork: p.poster ?? p.seriesPoster,
          systemCompatible: !needsVlc(e.stream),
          episodes: p.episodes?.map((x) => {
            const pr = all[x.videoId];
            return { id: x.videoId, label: x.label, title: x.title, still: x.still, watched: pr ? isWatched(pr) : false };
          }),
          currentEpisode: p.videoId,
          pause: p.pause,
        });
      } catch (err) {
        setPlayerOpen(false);
        throw err;
      }
    },
    [p.type, p.videoId, p.metaId, p.name, p.label, p.episodeTitle, p.next, p.poster, p.seriesPoster, p.episodes, p.pause, p.runtime],
  );

  const choose = useCallback(
    (e: Entry) => {
      const kind = playKind(e.stream);
      if (kind === "external") return void window.open(e.stream.externalUrl, "_blank", "noopener");
      if (kind === "torrent") return;
      tap();
      if (kind === "direct") setSeriesPrefs(p.metaId, { addon: e.addon, quality: quality(e.stream), bingeGroup: e.stream.behaviorHints?.bingeGroup });
      if (kind === "direct" && goesToVlc(e.stream)) return void launchNative(e);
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

  const startAt = useMemo(() => resumeTime(p.videoId), [p.videoId]);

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

  // Događaji iz nativnog playera: napredak, zatvaranje, sljedeća epizoda, jezik titla
  const progressRef = useRef(onProgress);
  const endedRef = useRef(onEnded);
  const metaRef = useRef(p.metaId);
  metaRef.current = p.metaId;
  const goEpisode = useRef((id: string) => router.push(watchHref(p.type, p.metaId, id, true)));
  goEpisode.current = (id: string) => router.push(watchHref(p.type, p.metaId, id, true));
  progressRef.current = onProgress;
  endedRef.current = onEnded;
  useEffect(() => {
    if (!hasNativePlayer()) return;
    const handles = [
      VlcPlayer.addListener("progress", (d) => progressRef.current(d.time, d.duration)),
      VlcPlayer.addListener("closed", (d) => { if (d.duration > 0) progressRef.current(d.time, d.duration); setPlayerOpen(false); setEpTick((n) => n + 1); }),
      VlcPlayer.addListener("next", () => endedRef.current()),
      VlcPlayer.addListener("episode", (d) => goEpisode.current(d.videoId)),
      VlcPlayer.addListener("subtitle", (d) => {
        setSubPref(d.lang === "off" ? null : d.lang);
        setSeriesPrefs(metaRef.current, { subLang: d.lang === "off" ? "off" : d.lang.toLowerCase() });
      }),
      VlcPlayer.addListener("series", (d) => {
        if (d.introEnd === -1) forgetIntro(metaRef.current);
        else setSeriesPrefs(metaRef.current, d);
      }),
    ];
    return () => { handles.forEach((h) => h.then((x) => x.remove())); };
  }, []);
  // povratak iz Infusea (lib/infuse.ts) osvježi napredak epizoda
  useEffect(() => {
    const f = () => setEpTick((n) => n + 1);
    window.addEventListener("lotus:player-closed", f);
    return () => window.removeEventListener("lotus:player-closed", f);
  }, []);

  const visible = settings.hideUnplayable ? entries.filter((e) => ["direct", "youtube"].includes(playKind(e.stream))) : entries;
  const filtered = visible.filter((e) => filter === "all" || e.addon === filter);
  const addons = [...new Set(visible.map((e) => e.addon))];
  const failed = (groups ?? []).filter((g) => g.error);
  const best = useMemo(() => (entries.length ? pickBest(entries, getSeriesPrefs(p.metaId), getSettings().preferredQuality) : null), [entries, p.metaId]);
  const shown = best && filtered.includes(best) ? [best, ...filtered.filter((e) => e !== best)] : filtered;
  const searching = groups === null || (wantsAuto && !autoChosen.current && !!best);
  const epTitle = p.episodeTitle && p.episodeTitle !== p.name ? p.episodeTitle : undefined;
  const sub = [p.label, epTitle].filter(Boolean);
  const resumeAt = useMemo(() => resumeTime(p.videoId), [p.videoId]);
  const refresh = () => { tap(); forgetStreams(p.type, p.videoId); setFilter("all"); setReload((n) => n + 1); };
  // po addonu (kao u Stremiju), addon s najboljim izvorom prvi
  const grouped = [...shown.reduce((m, e) => m.set(e.addon, [...(m.get(e.addon) ?? []), e]), new Map<string, Entry[]>())];
  // iOS aplikacija: izvori kao nativni (SwiftUI) ekran; ugrađeni web player i dalje je web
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
        const vlc = kind === "direct" && goesToVlc(e.stream);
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
          warn: !vlc && kind === "direct" ? browserWarning(e.stream) : null,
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
  const [nativeWatch] = useNativeScreen("LotusWatch", watchState, onWatchAction);

  const sourceList = (
    <>
    <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 py-1 md:mx-0 md:px-0">
      <button onClick={refresh} aria-label="Osvježi izvore" className="glass-lite flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-90">
        <svg viewBox="0 0 24 24" className={`h-4 w-4 ${groups === null ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4" /></svg>
      </button>
      {["all", ...addons].map((a) => (
        <button
          key={a}
          onClick={() => { tap(); setFilter(a); }}
          className={`h-10 shrink-0 rounded-full px-4 text-[14px] font-bold transition active:scale-95 ${filter === a ? "bg-fg text-bg" : "glass-lite text-fg/85"}`}
        >
          {a === "all" ? "Sve" : a}
        </button>
      ))}
    </div>

    {groups === null && [0, 1, 2].map((i) => <div key={i} className="h-[150px] animate-pulse rounded-2xl bg-white/[.07]" />)}

    {grouped.map(([addon, list]) => (
      <section key={addon} className="space-y-2.5">
        <h3 className="px-2 pt-3 text-[17px] font-extrabold md:text-[15px] md:text-fg/80">{addon}</h3>
        <ul className="space-y-2.5">
          {list.map((e) => (
            <SourceCard
              key={e.key}
              e={e}
              best={best?.key === e.key}
              active={selected?.key === e.key || nativeEntry?.key === e.key}
              vlc={native && playKind(e.stream) === "direct" && goesToVlc(e.stream)}
              onPlay={() => choose(e)}
            />
          ))}
        </ul>
      </section>
    ))}

    {groups && !visible.length && (
      <div className="rounded-2xl bg-white/[.07] px-4 py-5 text-center backdrop-blur-xl">
        <p className="text-[15px] font-bold">Nema izvora</p>
        <Link href="/settings/?c=izvori" className="mt-0.5 inline-block text-[13px] font-semibold text-accent-soft">Provjeri addone ›</Link>
      </div>
    )}
    {failed.length > 0 && (
      <p className="px-1 text-[12px] text-muted">Nisu odgovorili: {failed.map((f) => `${f.addon} (${f.error})`).join(", ")}</p>
    )}
    </>
  );

  return (
    <div className={selected ? "pb-12" : "pb-28 md:pb-0"}>
      {selected ? (
        <div className="mx-auto max-w-[1400px] px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] md:px-10 md:pt-[calc(env(safe-area-inset-top)+1.5rem)]">
          <div className="mb-3 flex items-center gap-3">
            <Link href={p.backHref} aria-label="Natrag" className="glass-lite flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-90">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
            </Link>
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
          <div className="mx-auto mt-6 max-w-[760px] space-y-2.5">{sourceList}</div>
        </div>
      ) : nativeWatch ? (
        <div className="min-h-svh" />
      ) : (
        <Backdrop p={p} />
      )}

      {!selected && !nativeWatch && (
        <div className="relative md:grid md:h-svh md:grid-cols-[minmax(0,1fr)_minmax(400px,540px)] lg:grid-cols-[minmax(0,1fr)_minmax(440px,600px)]">
          {/* lijevo: logo / naslov i epizode */}
          <div className="flex min-w-0 flex-col md:h-svh">
            <div className="px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] md:px-10 md:pt-[calc(env(safe-area-inset-top)+1.5rem)]">
              <Link href={p.backHref} onClick={() => tap()} aria-label="Natrag" className="glass flex h-10 w-10 items-center justify-center rounded-full active:scale-90">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
              </Link>
            </div>
            <div className="flex min-h-[22svh] flex-1 flex-col justify-end px-5 pb-5 md:justify-center md:px-12 md:pb-0">
              {/* mobitel: oznaka, naslov epizode, serija */}
              <div className="md:hidden">
                {p.label && <p className="text-[15px] font-extrabold drop-shadow">{p.label}</p>}
                <h1 className="mt-0.5 text-balance text-[32px] font-black leading-[1.08] tracking-tight drop-shadow-lg">{epTitle ?? p.name}</h1>
                {epTitle && <Link href={p.backHref} className="mt-0.5 inline-block text-[16px] font-bold text-fg/65 active:opacity-60">{p.name}</Link>}
              </div>
              {/* iPad / Mac: logo serije */}
              <div className="hidden md:block">
                {p.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.logo} alt={p.name} className="max-h-[170px] w-auto max-w-[85%] object-contain object-left drop-shadow-[0_4px_24px_rgba(0,0,0,.6)]" />
                ) : (
                  <h1 className="text-balance text-[52px] font-black leading-[1.05] tracking-tight drop-shadow-lg">{p.name}</h1>
                )}
                {sub.length > 0 && (
                  <p className="mt-4 text-[17px] font-bold text-fg/85 drop-shadow">
                    {p.label && <span className="text-accent-soft">{p.label}</span>}
                    {p.label && epTitle && <span className="px-1.5 text-fg/40">·</span>}
                    {epTitle}
                  </p>
                )}
              </div>
              {p.next && (
                <Link href={watchHref(p.type, p.metaId, p.next.videoId, true)} onClick={() => tap()} className="mt-2 flex w-fit items-center gap-1 text-[14px] font-bold text-fg/70 active:opacity-60">
                  Sljedeća: {p.next.label}
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="m9 6 6 6-6 6" /></svg>
                </Link>
              )}
            </div>
            {p.episodes && p.episodes.length > 1 && (
              <div className="hidden px-10 pb-28 md:block lg:pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
                <EpisodeRail p={p} compact />
              </div>
            )}
          </div>

          {/* desno: izvori */}
          <div className="no-scrollbar min-w-0 px-3 pb-[calc(env(safe-area-inset-bottom)+2rem)] md:h-svh md:overflow-y-auto md:pt-[calc(env(safe-area-inset-top)+1.25rem)] md:pb-28 md:pr-5 md:pl-0 lg:pb-8">
            <div className="space-y-2.5">
              {nativeEntry ? (
                <button onClick={() => { tap("medium"); launchNative(nativeEntry); }} className="flex w-full items-center gap-3 rounded-2xl bg-fg px-4 py-3 text-left text-bg active:scale-[0.98]">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                  <span className="min-w-0"><span className="block text-[16px] font-extrabold">Nastavi gledati</span><span className="block text-[12px] font-semibold opacity-60">Reproducira se u VLC-u</span></span>
                </button>
              ) : searching ? (
                <div className="glass-lite flex w-fit items-center gap-2.5 rounded-full px-4 py-2 text-[14px] font-bold">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white" />
                  {groups === null ? (wantsAuto ? "Pokrećem najbolji izvor…" : "Tražim izvore…") : "Pokrećem…"}
                </div>
              ) : best && resumeAt > 0 ? (
                <button onClick={() => choose(best)} className="glass-lite flex w-fit items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold active:scale-95">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                  Nastavi od {clock(resumeAt)}
                </button>
              ) : null}

              {sourceList}
            </div>
          </div>
        </div>
      )}

      {/* mobitel / kad se gleda u pregledniku: epizode ispod */}
      {p.episodes && p.episodes.length > 1 && !(nativeWatch && !selected) && (
        <div className={`relative mx-auto max-w-[1400px] px-4 pt-7 ${selected ? "md:px-10" : "md:hidden"}`}>
          <EpisodeRail p={p} />
        </div>
      )}
    </div>
  );
}

function clock(t: number) {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = Math.floor(t % 60);
  const mm = String(m).padStart(h ? 2 : 1, "0"), ss = String(sec).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function summary(i: StreamInfo) {
  return [i.quality === "?" ? null : i.quality, i.source, i.size].filter(Boolean).join(" · ") || "izvor";
}

/** Pozadina serije preko cijelog zaslona (iza logotipa i izvora) */
function Backdrop({ p }: { p: Props }) {
  const img = p.background ?? p.poster ?? p.seriesPoster;
  return (
    <div className="absolute inset-x-0 top-0 h-[46svh] overflow-hidden md:fixed md:inset-0 md:h-auto">
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="animate-kenburns absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-accent/30 to-bg" />
      )}
      <div className="absolute inset-0 bg-black/20 md:bg-black/35" />
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 via-30% to-transparent to-70% md:hidden" />
      <div className="absolute inset-0 hidden bg-gradient-to-r from-black/70 via-black/20 to-black/60 md:block" />
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/50 to-transparent" />
    </div>
  );
}

/** Ostale epizode iste sezone, trenutna označena */
function EpisodeRail({ p, compact }: { p: Props; compact?: boolean }) {
  const fallback = p.poster ?? p.seriesPoster;
  const [prog, setProg] = useState<Record<string, { pct: number; done: boolean }>>({});
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const all = readProgress();
    const out: Record<string, { pct: number; done: boolean }> = {};
    for (const x of p.episodes ?? []) {
      const e = all[x.videoId];
      if (e?.duration) out[x.videoId] = { pct: Math.min(100, (e.time / e.duration) * 100), done: isWatched(e) };
    }
    setProg(out);
    const cur = ref.current?.querySelector<HTMLElement>("[data-current]");
    if (cur && ref.current) ref.current.scrollLeft = cur.offsetLeft - 16;
  }, [p.episodes]);

  return (
    <section>
      <h2 className={compact ? "mb-2.5 text-[15px] font-extrabold text-fg/80" : "mb-3 text-[22px] font-black tracking-tight"}>Epizode</h2>
      <div ref={ref} className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 md:-mx-10 md:scroll-px-10 md:px-10">
        {p.episodes!.map((x) => {
          const cur = x.videoId === p.videoId;
          const pr = prog[x.videoId];
          return (
            <Link
              key={x.videoId}
              href={watchHref(p.type, p.metaId, x.videoId)}
              data-current={cur ? "" : undefined}
              onClick={() => tap()}
              className={`shrink-0 snap-start transition active:scale-[0.97] ${compact ? "w-40" : "w-[46vw] max-w-[240px] sm:w-56"}`}
            >
              <div className={`shimmer relative aspect-video overflow-hidden rounded-2xl ${cur ? "ring-[2.5px] ring-accent" : "ring-1 ring-white/10"}`}>
                {x.still ? (
                  <FadeImg src={x.still} alt="" loading="lazy" className={`h-full w-full object-cover ${pr?.done && !cur ? "opacity-60" : ""}`} />
                ) : (
                  // TMDB često nema slike epizoda: zamućena slika serije i veliki broj epizode
                  <>
                    {fallback && <FadeImg src={fallback} alt="" loading="lazy" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-[6px]" />}
                    <span className="absolute inset-0 bg-gradient-to-br from-white/[.06] to-black/40" />
                    <span className={`absolute inset-0 flex items-center justify-center text-[44px] font-black tabular-nums tracking-tight ${pr?.done && !cur ? "text-fg/35" : "text-fg/90"}`}>
                      {x.label.split("E").pop()}
                    </span>
                  </>
                )}
                {cur && <span className="absolute left-2 top-2 rounded-lg bg-accent px-2 py-0.5 text-[11px] font-extrabold">Sada</span>}
                {pr?.done && !cur && (
                  <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-black">
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
                  </span>
                )}
                {pr && !pr.done && pr.pct >= 3 && (
                  <div className="absolute inset-x-2 bottom-2 h-1 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-accent" style={{ width: `${pr.pct}%` }} /></div>
                )}
              </div>
              <p className={`mt-2 text-[12px] font-extrabold ${cur ? "text-accent-soft" : "text-muted"}`}>{x.label}</p>
              {!/^Epizoda \d+$/.test(x.title) && <p className="line-clamp-1 text-[14px] font-bold">{x.title}</p>}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** Jedan izvor: tekst addona onakav kakav jest (AIOStreams ga već lijepo složi) */
function SourceCard({ e, best, active, vlc, onPlay }: { e: Entry; best: boolean; active: boolean; vlc: boolean; onPlay: () => void }) {
  const i = useMemo(() => streamInfo(e.stream), [e.stream]);
  const kind = playKind(e.stream);
  const warn = !vlc && kind === "direct" ? browserWarning(e.stream) : null;
  const disabled = kind === "torrent";
  const name = (e.stream.name ?? e.addon).trim();
  const body = (e.stream.description ?? e.stream.title ?? "").trim();
  const bytes = e.stream.behaviorHints?.videoSize;
  const tags = [best && "Najbolje", vlc && (usesInfuse() ? "Infuse" : "VLC"), kind === "youtube" && "YouTube", kind === "external" && "Vanjska stranica", disabled && "Torrent bez debrida"].filter(Boolean) as string[];

  return (
    <li>
      <button
        onClick={onPlay}
        disabled={disabled}
        aria-label={`Pusti ${summary(i)}`}
        className={`block w-full rounded-2xl px-4 py-4 text-left transition active:scale-[0.985] md:py-3.5 md:backdrop-blur-2xl ${active ? "bg-accent/25 ring-[1.5px] ring-accent" : "bg-[#141418] active:bg-[#1c1c21] md:bg-white/[.09] md:ring-1 md:ring-white/[.06] md:active:bg-white/[.14]"} ${disabled ? "opacity-50" : ""}`}
      >
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 whitespace-pre-line text-[17px] font-extrabold leading-snug md:text-[15px]">{name}</p>
          {tags.map((t) => (
            <span key={t} className={`shrink-0 rounded-md px-1.5 py-[2px] text-[10px] font-black uppercase tracking-wide ${t === "Najbolje" ? "bg-accent text-white" : "bg-white/15 text-fg/80"}`}>{t}</span>
          ))}
        </div>
        {body && <p className="mt-1 whitespace-pre-line break-words text-[15px] font-bold leading-[1.6] tracking-[.01em] text-fg/80 md:text-[13.5px] md:font-semibold md:leading-[1.55] md:tracking-normal md:text-fg/85">{body}</p>}
        {bytes ? <span className="mt-2.5 inline-block rounded-lg bg-white/10 px-2.5 py-1 text-[13px] font-black uppercase md:rounded-md md:bg-black/55 md:px-2 md:py-[3px] md:text-[11px] tracking-wide text-fg/90">Veličina {fmtBytes(bytes)}</span> : null}
        {warn && <p className="mt-2 text-[12px] font-semibold text-gold">{warn}</p>}
      </button>
    </li>
  );
}

function fmtBytes(b: number) {
  const gb = b / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`;
}
