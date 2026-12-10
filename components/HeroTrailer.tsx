"use client";

import { useEffect, useRef, useState } from "react";

// Tihi trailer preko velikog plakata (YouTube). Pojavi se tek kad stvarno krene,
// pa ako YouTube ne radi, ostaje plakat.
type YTPlayer = { mute(): void; unMute(): void; destroy(): void; playVideo(): void };
declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement, o: object) => YTPlayer; PlayerState: { PLAYING: number; ENDED: number } };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<void> | null = null;
function loadApi() {
  if (window.YT?.Player) return Promise.resolve();
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(); };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.onerror = () => { apiPromise = null; reject(new Error("YouTube")); };
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

export function HeroTrailer({ ytKey, onEnd, muted }: { ytKey: string; onEnd: () => void; muted: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const [playing, setPlaying] = useState(false);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;

  useEffect(() => {
    let alive = true;
    loadApi()
      .then(() => {
        if (!alive || !host.current || !window.YT) return;
        const el = document.createElement("div");
        host.current.appendChild(el);
        player.current = new window.YT.Player(el, {
          videoId: ytKey,
          playerVars: { autoplay: 1, mute: 1, controls: 0, playsinline: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, disablekb: 1, fs: 0, start: 4 },
          events: {
            onReady: (e: { target: YTPlayer }) => { e.target.mute(); e.target.playVideo(); },
            onStateChange: (e: { data: number }) => {
              if (e.data === window.YT!.PlayerState.PLAYING) setPlaying(true);
              if (e.data === window.YT!.PlayerState.ENDED) { setPlaying(false); endRef.current(); }
            },
            onError: () => { setPlaying(false); endRef.current(); },
          },
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
      try { player.current?.destroy(); } catch {}
      player.current = null;
    };
  }, [ytKey]);

  useEffect(() => {
    if (!player.current) return;
    try { if (muted) player.current.mute(); else player.current.unMute(); } catch {}
  }, [muted]);

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-1000 ${playing ? "opacity-100" : "opacity-0"}`}>
      {/* 16:9 video razvučen da prekrije cijeli prostor */}
      <div
        ref={host}
        className="absolute left-1/2 top-1/2 aspect-video min-h-full min-w-full -translate-x-1/2 -translate-y-1/2 scale-[1.35] [&>iframe]:h-full [&>iframe]:w-full"
        style={{ width: "max(100%, calc(100% * 16 / 9))", height: "max(100%, calc(100vw * 9 / 16))" }}
      />
    </div>
  );
}
