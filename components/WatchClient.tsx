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
import { streamInfo, type StreamInfo } from "@/lib/streamInfo";
import { FadeImg } from "@/components/FadeImg";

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
  const filtered = visible.filter((e) => filter === "all" || quality(e.stream) === filter);
  const qualities = (["4K", "1080p", "720p", "480p", "?"] as Quality[]).filter((q) => visible.some((e) => quality(e.stream) === q));
  const failed = (groups ?? []).filter((g) => g.error);
  const best = useMemo(() => (entries.length ? pickBest(entries, getSeriesPrefs(p.metaId), getSettings().preferredQuality) : null), [entries, p.metaId]);
  const bestInfo = best ? streamInfo(best.stream) : null;
  const shown = best && filtered.includes(best) ? [best, ...filtered.filter((e) => e !== best)] : filtered;
  const searching = groups === null || (wantsAuto && !autoChosen.current && !!best);
  const epTitle = p.episodeTitle && p.episodeTitle !== p.name ? p.episodeTitle : undefined;
  const sub = [p.label, epTitle].filter(Boolean);

  return (
    <div className="pb-12">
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
        </div>
      ) : (
        <Hero p={p} epTitle={epTitle}>
          {nativeEntry ? (
            <>
              <BigButton onClick={() => launchNative(nativeEntry)}>Nastavi gledati</BigButton>
              <Meta parts={["Reproducira se u VLC-u", ...summaryParts(streamInfo(nativeEntry.stream))]} />
            </>
          ) : searching ? (
            <div className="flex h-[52px] items-center justify-center gap-3 rounded-2xl bg-white/10 text-[15px] font-bold backdrop-blur-xl">
              <span className="h-5 w-5 animate-spin rounded-full border-[2.5px] border-white/20 border-t-white" />
              {groups === null ? (wantsAuto ? "Pokrećem najbolji izvor…" : "Tražim izvore…") : "Pokrećem…"}
            </div>
          ) : best && bestInfo ? (
            <>
              <BigButton onClick={() => choose(best)}>{readProgress()[p.videoId]?.time ? "Nastavi" : "Pusti"}</BigButton>
              <Meta parts={["Najbolji izvor", ...summaryParts(bestInfo)]} />
            </>
          ) : (
            <div className="rounded-2xl bg-white/10 px-4 py-3.5 text-center backdrop-blur-xl">
              <p className="text-[15px] font-bold">Nema izvora za ovu epizodu</p>
              <Link href="/settings/" className="mt-0.5 inline-block text-[13px] font-semibold text-accent-soft">Provjeri addone ›</Link>
            </div>
          )}
          {p.next && (
            <Link href={watchHref(p.type, p.metaId, p.next.videoId, true)} onClick={() => tap()} className="mx-auto mt-3 flex w-fit items-center gap-1 text-[14px] font-bold text-fg/75 active:opacity-60">
              Sljedeća: {p.next.label}
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="m9 6 6 6-6 6" /></svg>
            </Link>
          )}
        </Hero>
      )}

      <div className="mx-auto max-w-[1400px] space-y-9 px-4 pt-7 md:px-10">
        {p.episodes && p.episodes.length > 1 && <EpisodeRail p={p} />}

        <section>
          <div className="mb-3 flex items-baseline gap-2">
            <h2 className="text-[22px] font-black tracking-tight">Izvori</h2>
            {groups && <span className="text-[15px] font-bold text-muted">{visible.length}</span>}
          </div>
          {qualities.length > 1 && (
            <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
              {(["all", ...qualities] as const).map((q) => (
                <button
                  key={q}
                  onClick={() => { tap(); setFilter(q); }}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-bold transition active:scale-95 ${filter === q ? "bg-fg text-bg" : "bg-white/[.07] text-fg/80"}`}
                >
                  {q === "all" ? "Sve" : q === "?" ? "Ostalo" : q}
                  <span className={`ml-1.5 ${filter === q ? "text-bg/50" : "text-muted"}`}>{q === "all" ? visible.length : visible.filter((e) => quality(e.stream) === q).length}</span>
                </button>
              ))}
            </div>
          )}

          {groups === null && (
            <div className="grid gap-2.5 md:grid-cols-2">
              {[0, 1, 2].map((i) => <div key={i} className="h-[104px] animate-pulse rounded-[1.3rem] bg-white/[.05]" />)}
            </div>
          )}

          <ul className="grid gap-2.5 md:grid-cols-2">
            {shown.map((e) => (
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

          {failed.length > 0 && (
            <p className="mt-4 text-[12px] text-muted">Nisu odgovorili: {failed.map((f) => `${f.addon} (${f.error})`).join(", ")}</p>
          )}
        </section>
      </div>
    </div>
  );
}

/** "1080p · WEB-DL · 1.2 GB" */
function summaryParts(i: StreamInfo) {
  return [i.quality === "?" ? null : i.quality, i.source, i.size].filter(Boolean) as string[];
}

/** Red sitnog teksta: dijelovi se ne lome u sredini (npr. "WEB-DL") */
function Meta({ parts }: { parts: string[] }) {
  return (
    <p className="mt-2.5 text-center text-[13px] font-semibold leading-relaxed text-fg/60">
      {parts.map((x, i) => (
        <span key={i} className="whitespace-nowrap">{i > 0 && <span className="px-1 text-fg/35">·</span>}{x}</span>
      ))}
    </p>
  );
}

function summary(i: StreamInfo) {
  return [i.quality === "?" ? null : i.quality, i.source, i.size].filter(Boolean).join(" · ") || "izvor";
}

function BigButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={() => { tap("medium"); onClick(); }} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-fg text-[17px] font-extrabold text-bg shadow-2xl shadow-black/40 transition active:scale-[0.97]">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
      {children}
    </button>
  );
}

/** Velika slika epizode preko cijele širine, naslov i glavna radnja na dnu */
function Hero({ p, epTitle, children }: { p: Props; epTitle?: string; children: React.ReactNode }) {
  const img = p.poster ?? p.seriesPoster;
  return (
    <div className="relative">
      <div className="relative h-[62svh] min-h-[420px] max-h-[720px] w-full overflow-hidden">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt="" className="animate-kenburns absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-accent/30 to-bg" />
        )}
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/70 via-35% to-transparent to-75%" />
      </div>
      <div className="absolute left-4 top-[calc(env(safe-area-inset-top)+0.75rem)] z-10 md:left-10">
        <Link href={p.backHref} onClick={() => tap()} aria-label="Natrag" className="glass flex h-10 w-10 items-center justify-center rounded-full active:scale-90">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
        </Link>
      </div>
      <div className="absolute inset-x-0 bottom-0">
        <div className="mx-auto w-full max-w-[560px] px-5 text-center">
          {p.label && <p className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-accent-soft">{p.label}</p>}
          <h1 className="mt-1 text-balance text-[28px] font-black leading-[1.08] tracking-tight drop-shadow-lg md:text-[40px]">
            {epTitle ?? p.name}
          </h1>
          {epTitle && (
            <Link href={p.backHref} className="mt-1.5 inline-block text-[15px] font-bold text-fg/70 active:opacity-60">{p.name}</Link>
          )}
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** Ostale epizode iste sezone, trenutna označena */
function EpisodeRail({ p }: { p: Props }) {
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
      <h2 className="mb-3 text-[22px] font-black tracking-tight">Epizode</h2>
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
              className="w-[46vw] max-w-[240px] shrink-0 snap-start transition active:scale-[0.97] sm:w-56"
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

const SUBQ: Record<string, string> = { "4K": "UHD", "1080p": "FHD", "720p": "HD", "480p": "SD", "?": "VIDEO" };
const QBADGE: Record<string, string> = {
  "4K": "bg-gradient-to-br from-[#f5d27a] to-[#c9962b] text-black",
  "1080p": "bg-white text-black",
  "720p": "bg-white/20 text-fg",
  "480p": "bg-white/10 text-fg/80",
  "?": "bg-white/10 text-fg/70",
};

function Chip({ children, tone }: { children: React.ReactNode; tone?: "green" | "accent" }) {
  const c = tone === "green" ? "bg-[#30d158]/15 text-[#5be37f]" : tone === "accent" ? "bg-accent/20 text-accent-soft" : "bg-white/[.07] text-fg/75";
  return <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-[3px] text-[12px] font-bold ${c}`}>{children}</span>;
}

/** Jedan izvor, čist prikaz umjesto sirovog teksta addona */
function SourceCard({ e, best, active, vlc, onPlay }: { e: Entry; best: boolean; active: boolean; vlc: boolean; onPlay: () => void }) {
  const [open, setOpen] = useState(false);
  const i = useMemo(() => streamInfo(e.stream), [e.stream]);
  const kind = playKind(e.stream);
  const warn = !vlc && kind === "direct" ? browserWarning(e.stream) : null;
  const q = i.quality === "?" ? "—" : i.quality === "1080p" ? "1080" : i.quality === "720p" ? "720" : i.quality === "480p" ? "480" : "4K";
  const head = [i.source, i.codec, i.hdr].filter(Boolean).join(" · ") || (i.quality === "?" ? "Video" : i.quality);
  const meta = [i.size, i.duration, i.audio && `${i.audio}${i.channels ? ` ${i.channels}` : ""}`].filter(Boolean);
  const subs = i.subLangs.slice(0, 2);
  const disabled = kind === "torrent";

  return (
    <li>
      <div className={`relative rounded-[1.3rem] p-3.5 transition ${active ? "bg-accent/15 ring-[1.5px] ring-accent" : "bg-[#141419] ring-1 ring-white/[.06]"} ${disabled ? "opacity-50" : ""}`}>
        <button onClick={onPlay} disabled={disabled} aria-label={`Pusti ${summary(i)}`} className="absolute inset-0 rounded-[1.3rem] active:bg-white/[.04]" />
        <div className="pointer-events-none relative flex gap-3">
          <div className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl ${QBADGE[i.quality]}`}>
            <span className="text-[15px] font-black leading-none">{q}</span>
            <span className="mt-0.5 text-[9px] font-extrabold leading-none tracking-wide opacity-60">{SUBQ[i.quality]}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="line-clamp-1 text-[16px] font-extrabold">{head}</p>
              {best && <span className="shrink-0 rounded-md bg-accent px-1.5 py-[1px] text-[10px] font-black uppercase tracking-wide">Najbolje</span>}
            </div>
            {meta.length > 0 && <p className="mt-0.5 line-clamp-1 text-[13px] font-semibold text-fg/60">{meta.join(" · ")}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {i.service && <Chip tone={i.cached ? "green" : undefined}>{i.cached && "⚡"}{i.service}{i.cached && i.service !== "Usenet" ? " · spremno" : ""}</Chip>}
              {subs.map((l) => <Chip key={l} tone={l === "Hrvatski" ? "accent" : undefined}>{l} titl</Chip>)}
              {i.subLangs.length > subs.length && <Chip>+{i.subLangs.length - subs.length} titlova</Chip>}
              {i.audioLangs.length > 0 && <Chip>{i.audioLangs.length > 2 ? `${i.audioLangs.length} audio jezika` : `${i.audioLangs.join(", ")} zvuk`}</Chip>}
              {vlc && <Chip>VLC</Chip>}
              {kind === "youtube" && <Chip>YouTube</Chip>}
              {kind === "external" && <Chip>Vanjska stranica</Chip>}
            </div>
          </div>
          {!disabled && (
            <span className={`mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${active || best ? "bg-fg text-bg" : "bg-white/10"}`}>
              <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            </span>
          )}
        </div>
        <div className="relative mt-2.5 flex items-center gap-2 pl-[60px] text-[12px] font-semibold text-muted">
          <span className="line-clamp-1 flex-1">
            {e.addon}{i.group ? ` · ${i.group}` : ""}
            {disabled && " · torrent bez debrida"}
          </span>
          <button onClick={() => { tap(); setOpen((o) => !o); }} className="flex shrink-0 items-center gap-0.5 rounded-full px-1 py-0.5 text-fg/60 active:opacity-60">
            Detalji
            <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
          </button>
        </div>
        {warn && <p className="relative mt-1.5 pl-[60px] text-[12px] font-semibold text-gold">{warn}</p>}
        {open && (
          <pre className="relative mt-2.5 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-black/40 p-3 font-sans text-[12px] leading-relaxed text-fg/70">
            {i.raw}{i.filename ? `\n\n${i.filename}` : ""}
          </pre>
        )}
      </div>
    </li>
  );
}
