"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { continueWatching, type ProgressEntry } from "@/lib/progress";

export function ResumeButton({ metaId, fallbackHref, label = "Gledaj" }: { metaId: string; fallbackHref: string; label?: string }) {
  const [last, setLast] = useState<ProgressEntry | null>(null);
  useEffect(() => setLast(continueWatching().find((e) => e.metaId === metaId) ?? null), [metaId]);

  const href = last
    ? `/watch/${encodeURIComponent(last.type)}/${encodeURIComponent(last.metaId)}?v=${encodeURIComponent(last.videoId)}`
    : fallbackHref;
  return (
    <Link href={href} className="flex items-center gap-2 rounded-full bg-fg px-7 py-3 font-bold text-bg shadow-xl transition hover:scale-105">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
      {last ? `Nastavi${last.label ? ` ${last.label}` : ""}` : label}
    </Link>
  );
}
