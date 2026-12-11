"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useHideTabBar } from "@/lib/tabbar";
import type { Stream, Subtitle } from "@/lib/addons/types";
import { langName, langPriority, pickSubtitle, setSubPref } from "@/lib/streams";
import { useSettings } from "@/lib/settings";
import { getSeriesPrefs, setSeriesPrefs } from "@/lib/seriesPrefs";
import { tap } from "@/lib/haptics";
import { subtitleBlobUrl } from "@/lib/subtitles";

interface Props {
  stream: Stream;
  subtitles: Subtitle[];
  title: string;
  startAt?: number;
  onProgress?: (time: number, duration: number) => void;
  onEnded?: () => void;
  /** U iOS aplikaciji: otvori isti izvor u nativnom VLC playeru */
  onNativePlay?: () => void;
  nextLabel?: string;
  metaId?: string;
}

const btn = "flex shrink-0 items-center whitespace-nowrap gap-1.5 rounded-full bg-white/[0.07] px-3.5 py-2 font-semibold ring-1 ring-white/10 transition hover:bg-white/15 active:scale-95";

export function Player({ stream, subtitles, title, startAt = 0, onProgress, onEnded, onNativePlay, nextLabel, metaId }: Props) {
  const series = useMemo(() => (metaId ? getSeriesPrefs(metaId) : {}), [metaId]);
  const [now, setNow] = useState(0);
  const introSkipped = useRef(false);
  const [settings, set] = useSettings();
  const [countdown, setCountdown] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLTrackElement>(null);
  const origCues = useRef<{ cue: TextTrackCue; start: number; end: number }[]>([]);
  const lastSave = useRef(0);

  const [error, setError] = useState<string | null>(null);
  const [sub, setSub] = useState<Subtitle | null>(null);
  const [userPicked, setUserPicked] = useState(false);
  const [offset, setOffsetState] = useState(() => (series.subDelayMs ?? 0) / 1000);
  const setOffset = (f: (o: number) => number) =>
    setOffsetState((o) => {
      const n = f(o);
      if (metaId) setSeriesPrefs(metaId, { subDelayMs: Math.round(n * 1000) });
      return n;
    });
  const [showSubMenu, setShowSubMenu] = useState(false);
  useHideTabBar(showSubMenu);
  const [subSrc, setSubSrc] = useState<string | null>(null);
  const [subErr, setSubErr] = useState(false);

  const url = stream.url;

  // Učitaj video: HLS (.m3u8) preko hls.js, sve ostalo izravno
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !url) return;
    setError(null);
    let hls: import("hls.js").default | null = null;
    const isHls = /\.m3u8(\?|$)/i.test(url);
    if (isHls && !video.canPlayType("application/vnd.apple.mpegurl")) {
      import("hls.js").then(({ default: Hls }) => {
        if (!Hls.isSupported()) return setError("Preglednik ne podržava HLS.");
        hls = new Hls();
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_e, d) => d.fatal && setError(`HLS greška: ${d.details}`));
      });
    } else {
      video.src = url;
    }
    video.play().catch(() => {});
    return () => {
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [url]);

  // brzina iz Postavki
  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = settings.speed;
  }, [settings.speed]);

  // odbrojavanje do sljedeće epizode
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) { setCountdown(null); onEnded?.(); return; }
    const t = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [countdown, onEnded]);

  const seek = (d: number) => {
    const v = videoRef.current;
    if (v) v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + d));
  };
  // Automatski odaberi titl kad stignu (dok korisnik sam ne odabere)
  useEffect(() => {
    if (!userPicked) setSub(pickSubtitle(subtitles, series.subLang));
  }, [subtitles, userPicked, series.subLang]);

  // Preuzmi odabrani titl (SRT → VTT) i napravi lokalni URL za <track>
  useEffect(() => {
    setSubSrc(null);
    setSubErr(false);
    if (!sub) return;
    let alive = true;
    let made: string | null = null;
    subtitleBlobUrl(sub.url).then(
      (u) => { made = u; if (alive) setSubSrc(u); else URL.revokeObjectURL(u); },
      () => alive && setSubErr(true),
    );
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [sub]);

  // Kad se titl učita: uključi ga i zapamti originalna vremena (za pomak)
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const onLoad = () => {
      el.track.mode = "showing";
      origCues.current = Array.from(el.track.cues ?? []).map((c) => ({ cue: c, start: c.startTime, end: c.endTime }));
      applyOffset(offset);
    };
    el.addEventListener("load", onLoad);
    if (el.readyState === 2) onLoad();
    return () => el.removeEventListener("load", onLoad);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subSrc]);

  function applyOffset(o: number) {
    for (const { cue, start, end } of origCues.current) {
      cue.startTime = Math.max(0, start + o);
      cue.endTime = Math.max(0, end + o);
    }
  }
  useEffect(() => applyOffset(offset), [offset]);

  const grouped = useMemo(() => {
    const m = new Map<string, Subtitle[]>();
    for (const s of subtitles) {
      const k = s.lang?.toLowerCase() ?? "?";
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(s);
    }
    return [...m.entries()].sort((a, b) => langPriority(a[0]) - langPriority(b[0]) || langName(a[0]).localeCompare(langName(b[0])));
  }, [subtitles]);

  function chooseSub(s: Subtitle | null) {
    setUserPicked(true);
    setSub(s);
    setSubPref(s ? s.lang : null);
    if (metaId) setSeriesPrefs(metaId, { subLang: s ? s.lang.toLowerCase() : "off" });
    setShowSubMenu(false);
  }

  // Playlista za VLC/mpv na računalu
  const m3uHref = useMemo(
    () => (url ? URL.createObjectURL(new Blob([`#EXTM3U\n#EXTINF:-1,${title}\n${url}\n`], { type: "audio/x-mpegurl" })) : undefined),
    [url, title],
  );
  const [ios, setIos] = useState(false);
  useEffect(() => setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)), []);
  const enc = url ? encodeURIComponent(url) : "";
  const externalApps = url
    ? ios && onNativePlay
      ? [{ label: "Infuse", href: `infuse://x-callback-url/play?url=${enc}`, download: undefined }]
      : ios
      ? [
          { label: "VLC", href: `vlc-x-callback://x-callback-url/stream?url=${enc}`, download: undefined },
          { label: "Infuse", href: `infuse://x-callback-url/play?url=${enc}`, download: undefined },
        ]
      : [{ label: "VLC / mpv", href: m3uHref!, download: `${title}.m3u` }]
    : [];

  if (stream.ytId) {
    return (
      <div className="aspect-video overflow-hidden rounded-xl bg-black ring-1 ring-border">
        <iframe
          className="h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${stream.ytId}?autoplay=1&start=${Math.floor(startAt)}`}
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
          title={title}
        />
      </div>
    );
  }

  return (
    <div>
      <style>{`.lotus-video::cue{font-size:${settings.subSize}%;color:${settings.subColor};background:rgba(0,0,0,${settings.subBg / 100});font-weight:${settings.subBold ? 700 : 500};text-shadow:${settings.subOutline ? "0 0 3px #000,0 0 3px #000,1px 1px 2px #000" : "none"};line-height:1.3}`}</style>
      <div className="relative overflow-hidden rounded-2xl bg-black shadow-2xl shadow-black/60 ring-1 ring-white/10">
        <video
          ref={videoRef}
          className="lotus-video aspect-video w-full bg-black"
          controls
          autoPlay
          playsInline
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            v.playbackRate = settings.speed;
            if (startAt > 30 && startAt < v.duration * 0.95) v.currentTime = startAt;
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            setNow(v.currentTime);
            // automatski preskoči zapamćeni uvod
            if (!introSkipped.current && settings.introAutoSkip && series.introEnd && v.currentTime >= (series.introStart ?? 0) && v.currentTime < series.introEnd - 1) {
              introSkipped.current = true;
              v.currentTime = series.introEnd;
            }
            if (Date.now() - lastSave.current > 5000 && v.duration) {
              lastSave.current = Date.now();
              onProgress?.(v.currentTime, v.duration);
            }
          }}
          onPause={(e) => e.currentTarget.duration && onProgress?.(e.currentTarget.currentTime, e.currentTarget.duration)}
          onEnded={(e) => {
            onProgress?.(e.currentTarget.duration, e.currentTarget.duration);
            if (nextLabel && settings.autoplayNext) setCountdown(settings.nextCountdown);
          }}
          onError={() =>
            setError("Preglednik ne može pustiti ovaj izvor (najčešće MKV, HEVC ili DTS zvuk). Probaj drugi izvor ili ga otvori u vanjskom playeru.")
          }
        >
          {sub && subSrc && (
            <track
              key={subSrc}
              ref={trackRef}
              kind="subtitles"
              src={subSrc}
              srcLang={sub.lang}
              label={langName(sub.lang)}
              default
            />
          )}
        </video>
        {/* Preskoči uvod: zapamćen za seriju, ili u prvih 6 minuta (preskače zadanih 90 s) */}
        {!error && countdown === null && (series.introEnd ? now >= (series.introStart ?? 0) && now < series.introEnd - 1 : now > 5 && now < 360) && (
          <button
            onClick={() => {
              const v = videoRef.current;
              if (!v) return;
              tap("medium");
              introSkipped.current = true;
              if (series.introEnd) v.currentTime = series.introEnd;
              else {
                const end = v.currentTime + settings.introDefault;
                if (metaId) setSeriesPrefs(metaId, { introStart: Math.max(0, v.currentTime - 2), introEnd: end });
                v.currentTime = end;
              }
            }}
            className="glass absolute bottom-16 right-4 z-10 rounded-full px-5 py-2.5 text-sm font-bold shadow-xl active:scale-95"
          >
            Preskoči uvod ⏭
          </button>
        )}
        {/* Sljedeća epizoda: tek kad krene odjavna špica (zapamćena za seriju ili zadnje 2 min) */}
        {(() => {
          const dur = videoRef.current?.duration ?? 0;
          if (error || countdown !== null || !nextLabel || !isFinite(dur) || dur < 60) return null;
          const outroAt = series.outroFromEnd ? dur - series.outroFromEnd : dur - (dur > 1200 ? 120 : 45);
          if (now < outroAt) return null;
          const left = Math.max(0, Math.min(1, (now - outroAt) / Math.max(1, dur - outroAt)));
          return (
            <button
              onClick={() => { tap("medium"); onEnded?.(); }}
              className="absolute bottom-16 right-4 z-10 flex items-center gap-2 overflow-hidden rounded-full bg-white/85 px-5 py-2.5 text-sm font-bold text-black shadow-xl backdrop-blur active:scale-95"
            >
              <span aria-hidden className="absolute inset-y-0 left-0 bg-white transition-[width] duration-500" style={{ width: `${left * 100}%` }} />
              <span className="relative">Sljedeća: {nextLabel}</span>
              <svg viewBox="0 0 24 24" className="relative h-4 w-4" fill="currentColor"><path d="M5 5v14l9-7zM16 5h3v14h-3z" /></svg>
            </button>
          );
        })()}
        {countdown !== null && nextLabel && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/80 p-6 text-center backdrop-blur-sm">
            <p className="text-sm font-semibold uppercase tracking-widest text-muted">Sljedeća epizoda</p>
            <p className="text-3xl font-black">{nextLabel}</p>
            <div className="relative flex h-20 w-20 items-center justify-center">
              <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
                <circle cx="20" cy="20" r="17" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" />
                <circle cx="20" cy="20" r="17" fill="none" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={106.8} strokeDashoffset={106.8 * (1 - countdown / Math.max(1, settings.nextCountdown))} className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
              </svg>
              <span className="text-3xl font-black tabular-nums">{countdown}</span>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setCountdown(null); onEnded?.(); }} className="rounded-full bg-fg px-6 py-2.5 font-bold text-bg">▶ Pusti sada</button>
              <button onClick={() => setCountdown(null)} className="rounded-full bg-white/10 px-6 py-2.5 font-semibold">Odustani</button>
            </div>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/85 p-6 text-center">
            <p className="max-w-md">{error}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {onNativePlay && (
                <button onClick={onNativePlay} className="rounded-full bg-fg px-5 py-2 font-bold text-bg">▶ Pusti u VLC playeru</button>
              )}
              {externalApps.map((a) => (
                <a key={a.label} href={a.href} download={a.download} className="rounded-full bg-accent px-5 py-2 font-semibold">Otvori u: {a.label}</a>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Traka s alatima ispod playera */}
      <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 pb-1 text-sm md:mx-0 md:flex-wrap md:px-0">
        <button onClick={() => seek(-settings.seekStep)} className={btn} aria-label="Natrag">↺ {settings.seekStep}</button>
        <button onClick={() => seek(settings.seekStep)} className={btn} aria-label="Naprijed">{settings.seekStep} ↻</button>

        <button onClick={() => setShowSubMenu(true)} className={btn}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M7 13h4M13 13h4M7 16h10" /></svg>
          {sub ? langName(sub.lang) : "Bez titla"}{subErr ? " ⚠" : ""}
        </button>

        {sub && (
          <div className="flex shrink-0 items-center rounded-full bg-white/[0.07] ring-1 ring-white/10">
            <button onClick={() => setOffset((o) => +(o - 0.5).toFixed(1))} className="px-3 py-2 font-bold" title="Titlovi ranije">−</button>
            <span className="w-16 text-center text-xs tabular-nums">{offset > 0 ? "+" : ""}{offset.toFixed(1)} s</span>
            <button onClick={() => setOffset((o) => +(o + 0.5).toFixed(1))} className="px-3 py-2 font-bold" title="Titlovi kasnije">+</button>
          </div>
        )}

        <label className={`${btn} relative`}>
          {settings.speed}×
          <select value={settings.speed} onChange={(e) => set({ speed: Number(e.target.value) })} className="absolute inset-0 opacity-0">
            {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((v) => <option key={v} value={v}>{v}×</option>)}
          </select>
        </label>

        {url && (
          <>
            {onNativePlay && (
              <button onClick={onNativePlay} className="flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-4 py-2 font-bold active:scale-95">▶ VLC player</button>
            )}
            {externalApps.map((a) => (
              <a key={a.label} href={a.href} download={a.download} className={btn}>{a.label}</a>
            ))}
            <button onClick={() => navigator.clipboard.writeText(url!)} className={btn}>Kopiraj link</button>
          </>
        )}
      </div>

      {showSubMenu && createPortal(
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center" onClick={() => setShowSubMenu(false)}>
          <div onClick={(e) => e.stopPropagation()} className="max-h-[75vh] w-full max-w-md animate-fadeup overflow-y-auto rounded-t-3xl bg-surface p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] ring-1 ring-white/10 sm:rounded-3xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
            <p className="px-3 pb-2 text-lg font-bold">Titlovi <span className="text-sm font-normal text-muted">({subtitles.length})</span></p>
            <div className="overflow-hidden rounded-2xl bg-surface-2">
              <button onClick={() => chooseSub(null)} className="flex w-full justify-between border-b border-white/5 px-4 py-3 text-left">
                Isključeni {!sub && <span className="text-accent">✓</span>}
              </button>
              {grouped.map(([lang, list]) => (
                <div key={lang}>
                  <p className="bg-black/20 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted">{langName(lang)}</p>
                  {list.map((s, i) => (
                    <button key={s.url} onClick={() => chooseSub(s)} className="flex w-full justify-between border-b border-white/5 px-4 py-3 text-left last:border-0">
                      {langName(lang)} #{i + 1} {sub?.url === s.url && <span className="text-accent">✓</span>}
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <p className="px-3 pt-3 text-xs text-muted">Veličinu, boju i redoslijed jezika mijenjaš u Profil → Titlovi.</p>
          </div>
        </div>
      , document.body)}
    </div>
  );
}
