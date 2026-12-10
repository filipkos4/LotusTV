"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Stream, Subtitle } from "@/lib/addons/types";
import { DEFAULT_SUB_LANGS, langName, pickSubtitle, setSubPref } from "@/lib/streams";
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
}

const SUB_SIZE_KEY = "lotus:subSize";

export function Player({ stream, subtitles, title, startAt = 0, onProgress, onEnded, onNativePlay }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLTrackElement>(null);
  const origCues = useRef<{ cue: TextTrackCue; start: number; end: number }[]>([]);
  const lastSave = useRef(0);

  const [error, setError] = useState<string | null>(null);
  const [sub, setSub] = useState<Subtitle | null>(null);
  const [userPicked, setUserPicked] = useState(false);
  const [offset, setOffset] = useState(0);
  const [size, setSize] = useState(100);
  const [showSubMenu, setShowSubMenu] = useState(false);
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

  useEffect(() => {
    setSize(Number(localStorage.getItem(SUB_SIZE_KEY) ?? 100));
  }, []);

  // Automatski odaberi titl kad stignu (dok korisnik sam ne odabere)
  useEffect(() => {
    if (!userPicked) setSub(pickSubtitle(subtitles));
  }, [subtitles, userPicked]);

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
    const prio = (l: string) => {
      const i = DEFAULT_SUB_LANGS.indexOf(l);
      return i < 0 ? 99 : i;
    };
    return [...m.entries()].sort((a, b) => prio(a[0]) - prio(b[0]) || langName(a[0]).localeCompare(langName(b[0])));
  }, [subtitles]);

  function chooseSub(s: Subtitle | null) {
    setUserPicked(true);
    setSub(s);
    setOffset(0);
    setSubPref(s ? s.lang : null);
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
      <style>{`.lotus-video::cue{font-size:${size}%;background:rgba(0,0,0,.55);line-height:1.3}`}</style>
      <div className="relative overflow-hidden rounded-2xl bg-black shadow-2xl shadow-black/60 ring-1 ring-white/10">
        <video
          ref={videoRef}
          className="lotus-video aspect-video w-full bg-black"
          controls
          autoPlay
          playsInline
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (startAt > 30 && startAt < v.duration * 0.95) v.currentTime = startAt;
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (Date.now() - lastSave.current > 5000 && v.duration) {
              lastSave.current = Date.now();
              onProgress?.(v.currentTime, v.duration);
            }
          }}
          onPause={(e) => e.currentTarget.duration && onProgress?.(e.currentTarget.currentTime, e.currentTarget.duration)}
          onEnded={(e) => {
            onProgress?.(e.currentTarget.duration, e.currentTarget.duration);
            onEnded?.();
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
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <div className="relative">
          <button onClick={() => setShowSubMenu((v) => !v)} className="rounded-md bg-surface-2 px-3 py-1.5 hover:bg-border">
            Titlovi: {sub ? langName(sub.lang) : "isključeni"}{subErr ? " ⚠" : ""} <span className="text-muted">({subtitles.length})</span>
          </button>
          {showSubMenu && (
            <div className="absolute left-0 top-full z-20 mt-1 max-h-80 w-72 overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-xl">
              <button onClick={() => chooseSub(null)} className={`block w-full rounded px-3 py-1.5 text-left hover:bg-surface-2 ${!sub ? "text-accent-soft" : ""}`}>
                Isključeni
              </button>
              {grouped.map(([lang, list]) => (
                <div key={lang}>
                  <p className="px-3 pt-2 text-xs font-semibold uppercase text-muted">{langName(lang)}</p>
                  {list.map((s, i) => (
                    <button
                      key={s.url}
                      onClick={() => chooseSub(s)}
                      className={`block w-full rounded px-3 py-1.5 text-left hover:bg-surface-2 ${sub?.url === s.url ? "text-accent-soft" : ""}`}
                    >
                      {langName(lang)} #{i + 1}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        {sub && (
          <div className="flex items-center gap-1 rounded-md bg-surface-2 px-1">
            <button onClick={() => setOffset((o) => +(o - 0.5).toFixed(1))} className="px-2 py-1.5 hover:text-accent-soft" title="Titlovi ranije">−</button>
            <span className="w-24 text-center text-xs">Pomak {offset > 0 ? "+" : ""}{offset.toFixed(1)} s</span>
            <button onClick={() => setOffset((o) => +(o + 0.5).toFixed(1))} className="px-2 py-1.5 hover:text-accent-soft" title="Titlovi kasnije">+</button>
          </div>
        )}

        <div className="flex items-center gap-1 rounded-md bg-surface-2 px-1">
          <button
            onClick={() => setSize((s) => { const n = Math.max(60, s - 10); localStorage.setItem(SUB_SIZE_KEY, String(n)); return n; })}
            className="px-2 py-1.5 text-xs hover:text-accent-soft"
          >A−</button>
          <button
            onClick={() => setSize((s) => { const n = Math.min(200, s + 10); localStorage.setItem(SUB_SIZE_KEY, String(n)); return n; })}
            className="px-2 py-1.5 hover:text-accent-soft"
          >A+</button>
        </div>

        {url && (
          <>
            {onNativePlay && (
              <button onClick={onNativePlay} className="ml-auto rounded-md bg-accent px-3 py-1.5 font-semibold">▶ VLC player</button>
            )}
            {externalApps.map((a, i) => (
              <a key={a.label} href={a.href} download={a.download} className={`${i === 0 && !onNativePlay ? "ml-auto" : ""} rounded-md bg-surface-2 px-3 py-1.5 hover:bg-border`}>{a.label}</a>
            ))}
            <button onClick={() => navigator.clipboard.writeText(url!)} className="rounded-md bg-surface-2 px-3 py-1.5 hover:bg-border">
              Kopiraj link
            </button>
          </>
        )}
      </div>
    </div>
  );
}
