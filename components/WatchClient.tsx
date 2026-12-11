"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AddonResult, Stream, Subtitle } from "@/lib/addons/types";
import { browserWarning, labelSubtitles, pickBest, pickSubtitle, playKind, quality, setSubPref, sortStreams, type Quality } from "@/lib/streams";
import { forgetIntro, getSeriesPrefs, setSeriesPrefs } from "@/lib/seriesPrefs";
import { tap } from "@/lib/haptics";
import { hasNativePlayer, needsVlc, VlcPlayer, vlcPrefs } from "@/lib/native";
import { getSettings, useSettings } from "@/lib/settings";
import { isWatched, readProgress, saveProgress } from "@/lib/progress";
import { Player } from "@/components/Player";
import { watchHref } from "@/lib/mappers";
import { getStreams, getSubtitles, prefetchStreams } from "@/lib/addons/api";

interface Props {
  type: string;
  metaId: string;
  videoId: string;
  name: string;
  poster?: string;
  seriesPoster?: string;
  label?: string;
  episodeTitle?: string;
  backHref: string;
  next?: { videoId: string; label: string };
  episodes?: { videoId: string; label: string; title: string; still?: string }[];
  /** došao s "▶ Pusti": odmah pokreni najbolji izvor */
  auto?: boolean;
}

type Entry = { stream: Stream; addon: string; key: string };

/** Ide li izvor u VLC player (ovisno o Postavke → Reprodukcija → Player) */
function goesToVlc(stream: Stream) {
  if (!hasNativePlayer()) return false;
  const mode = getSettings().player;
  return mode === "vlc" || (mode === "auto" && needsVlc(stream));
}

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
  const [filter, setFilter] = useState<Quality | "all">("all");
  const [nativeEntry, setNativeEntry] = useState<Entry | null>(null);
  const [native, setNative] = useState(false);
  const autoChosen = useRef(false);
  const [settings] = useSettings();

  useEffect(() => setNative(hasNativePlayer()), []);

  // 1) dohvati izvore iz svih addona
  useEffect(() => {
    setGroups(null);
    setSelected(null);
    setNativeEntry(null);
    autoChosen.current = false;
    getStreams(p.type, p.videoId).then(setGroups).catch(() => setGroups([]));
  }, [p.type, p.videoId]);

  // sljedeća epizoda: izvori se traže unaprijed, pa krene odmah
  useEffect(() => {
    if (!groups || !p.next) return;
    const t = setTimeout(() => prefetchStreams(p.type, p.next!.videoId), 4000);
    return () => clearTimeout(t);
  }, [groups, p.type, p.next]);

  const entries: Entry[] = useMemo(
    () =>
      sortStreams(
        (groups ?? []).flatMap((g) => g.items.map((s, i) => ({ stream: s, addon: g.addon, key: `${g.addonId}#${i}` }))),
      ),
    [groups],
  );


  // 3) titlovi: addoni + titlovi iz samog streama (s imenom datoteke za bolje podudaranje)
  useEffect(() => {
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
          const pr = readProgress()[x.videoId];
          return { id: x.videoId, label: x.label, title: x.title, still: x.still, watched: pr ? isWatched(pr) : false };
        }),
        currentEpisode: p.videoId,
      });
    },
    [p.type, p.videoId, p.metaId, p.name, p.label, p.episodeTitle, p.next?.label, p.poster, p.seriesPoster, p.episodes],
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
    }
  }, [entries, choose, wantsAuto, p.metaId]);

  const startAt = useMemo(() => resumeTime(p.videoId), [p.videoId]);

  const onProgress = useCallback(
    (time: number, duration: number) =>
      saveProgress({
        videoId: p.videoId, metaId: p.metaId, type: p.type, name: p.name, poster: p.poster, seriesPoster: p.seriesPoster,
        label: p.label, episodeTitle: p.episodeTitle, next: p.next, time, duration, updatedAt: Date.now(),
      }),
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
      VlcPlayer.addListener("closed", (d) => { if (d.duration > 0) progressRef.current(d.time, d.duration); }),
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

  const visible = settings.hideUnplayable ? entries.filter((e) => ["direct", "youtube"].includes(playKind(e.stream))) : entries;
  const shown = visible.filter((e) => filter === "all" || quality(e.stream) === filter);
  const qualities = [...new Set(entries.map((e) => quality(e.stream)))];
  const failed = (groups ?? []).filter((g) => g.error);

  return (
    <div className="mx-auto max-w-[1400px] px-4 pt-[calc(env(safe-area-inset-top)+4.5rem)] md:px-10 md:pt-[calc(env(safe-area-inset-top)+2rem)]">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
        <Link href={p.backHref} className="text-xl font-black tracking-tight hover:text-accent-soft md:text-3xl">
          {p.name}
        </Link>
        {p.label && <span className="text-muted">{p.label}{p.episodeTitle ? ` · ${p.episodeTitle}` : ""}</span>}
      </div>

      {nativeEntry && !selected ? (
        <Stage poster={p.poster} label={p.label} title={p.episodeTitle}>
          <p className="text-[15px] font-semibold text-fg/75">Reproducira se u VLC playeru</p>
          <button onClick={() => launchNative(nativeEntry)} className="mt-3 flex items-center gap-2 rounded-full bg-fg px-6 py-3 font-bold text-bg shadow-xl active:scale-95">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>Nastavi gledati
          </button>
        </Stage>
      ) : selected ? (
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
      ) : (
        <Stage poster={p.poster} label={p.label} title={p.episodeTitle}>
          {(groups === null || (wantsAuto && !autoChosen.current && entries.length > 0)) ? (
            <span className="relative mb-3 flex h-14 w-14 items-center justify-center">
              <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-white/15 border-t-accent" />
              <svg viewBox="0 0 24 24" className="ml-0.5 h-6 w-6" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            </span>
          ) : null}
          <p className="text-[16px] font-bold">
            {groups === null ? (wantsAuto ? "Pokrećem najbolji izvor…" : "Tražim izvore…") : entries.length ? "Odaberi izvor ispod" : "Nema izvora"}
          </p>
          {groups === null && <p className="mt-1 text-[13px] text-fg/55">Pitam addone za najbolju kvalitetu</p>}
        </Stage>
      )}

      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-lg font-semibold">Izvori {groups && <span className="text-muted">({entries.length})</span>}</h2>
          {qualities.length > 1 &&
            (["all", ...qualities] as const).map((q) => (
              <button
                key={q}
                onClick={() => setFilter(q)}
                className={`rounded-full px-3 py-1 text-xs ${filter === q ? "bg-fg text-bg font-semibold" : "bg-surface-2 hover:bg-border"}`}
              >
                {q === "all" ? "Sve" : q === "?" ? "Ostalo" : q}
              </button>
            ))}
        </div>

        {groups !== null && entries.length === 0 && (
          <div className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">
            Nijedan addon nije vratio izvor za ovu epizodu.{" "}
            <Link href="/settings/" className="text-accent-soft underline">Provjeri addone</Link> (npr. je li AIOStreams instaliran i uključen).
          </div>
        )}

        <ul className="grid gap-2 md:grid-cols-2">
          {shown.map((e) => {
            const kind = playKind(e.stream);
            const warn = browserWarning(e.stream);
            const active = selected?.key === e.key || nativeEntry?.key === e.key;
            return (
              <li key={e.key}>
                <button
                  onClick={() => choose(e)}
                  disabled={kind === "torrent"}
                  className={`flex w-full gap-3 rounded-xl border p-3 text-left transition ${
                    active ? "border-accent bg-accent/10" : "border-white/5 bg-surface hover:border-white/20"
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <span className="w-14 shrink-0 rounded bg-surface-2 py-1 text-center text-xs font-bold">
                    {quality(e.stream) === "?" ? "—" : quality(e.stream)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block whitespace-pre-line text-sm font-medium">{e.stream.name ?? e.addon}</span>
                    {(e.stream.title ?? e.stream.description) && (
                      <span className="mt-0.5 block whitespace-pre-line text-xs text-muted line-clamp-4">
                        {e.stream.title ?? e.stream.description}
                      </span>
                    )}
                    <span className="mt-1 block text-[11px] text-muted">
                      {e.addon}
                      {kind === "torrent" && " · Torrent bez debrida: u AIOStreamsu uključi debrid servis"}
                      {kind === "external" && " · Otvara se na vanjskoj stranici"}
                      {kind === "youtube" && " · YouTube"}
                    </span>
                    {native && kind === "direct" && goesToVlc(e.stream) ? (
                      <span className="mt-1 block text-[11px] text-green-400">▶ VLC player</span>
                    ) : warn ? (
                      <span className="mt-1 block text-[11px] text-gold">⚠ {warn}</span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {failed.length > 0 && (
          <p className="mt-4 text-xs text-muted">
            Nisu odgovorili: {failed.map((f) => `${f.addon} (${f.error})`).join(", ")}
          </p>
        )}
      </section>
    </div>
  );
}

/** Velika slika epizode s porukom u sredini (dok se traže izvori) */
function Stage({ poster, label, title, children }: { poster?: string; label?: string; title?: string; children: React.ReactNode }) {
  return (
    <div className="relative flex aspect-video flex-col items-center justify-center overflow-hidden rounded-2xl bg-surface text-center ring-1 ring-white/10 md:rounded-3xl">
      {poster && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="absolute inset-0 h-full w-full scale-105 object-cover opacity-70 blur-[2px]" />
      )}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,.45),rgba(0,0,0,.85))]" />
      <div className="relative flex flex-col items-center px-6">{children}</div>
      {(label || title) && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-left md:p-5">
          {label && <p className="text-[12px] font-bold uppercase tracking-wider text-accent-soft">{label}</p>}
          {title && <p className="line-clamp-1 text-[15px] font-bold md:text-lg">{title}</p>}
        </div>
      )}
    </div>
  );
}
