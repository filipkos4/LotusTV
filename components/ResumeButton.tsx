"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { continueWatching, type ContinueItem } from "@/lib/progress";
import { watchHref } from "@/lib/mappers";
import { prefetchStreams } from "@/lib/addons/api";
import { tap } from "@/lib/haptics";

/** "▶ Pusti": jednim dodirom pokreće najbolji izvor (nastavak, sljedeća epizoda ili E1) */
export function ResumeButton({ metaId, fallbackHref, label = "Pusti", className = "" }: { metaId: string; fallbackHref: string; label?: string; className?: string }) {
  const [last, setLast] = useState<ContinueItem | null>(null);
  useEffect(() => setLast(continueWatching().find((e) => e.metaId === metaId) ?? null), [metaId]);

  const href = last ? watchHref(last.type, last.metaId, last.videoId, true) : fallbackHref.includes("/watch/") ? `${fallbackHref}&auto=1` : fallbackHref;

  // izvori se traže već sada, pa video krene čim dodirneš
  useEffect(() => {
    if (!href.includes("/watch/")) return;
    const q = new URLSearchParams(href.split("?")[1]);
    const t = setTimeout(() => prefetchStreams(q.get("type") ?? "series", q.get("v") ?? ""), 600);
    return () => clearTimeout(t);
  }, [href]);

  const text = last ? (last.isNext ? `Pusti ${last.label ?? ""}` : `Nastavi${last.label ? ` ${last.label}` : ""}`) : label;
  return (
    <Link href={href} onClick={() => tap("medium")} className={`flex items-center justify-center gap-2 rounded-full bg-fg px-7 py-3 font-bold text-bg shadow-xl transition hover:scale-105 active:scale-95 ${className}`}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
      {text}
    </Link>
  );
}
