"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { continueWatching, type ProgressEntry } from "@/lib/progress";

export function ResumeButton({ metaId, fallbackHref }: { metaId: string; fallbackHref: string }) {
  const [last, setLast] = useState<ProgressEntry | null>(null);
  useEffect(() => setLast(continueWatching().find((e) => e.metaId === metaId) ?? null), [metaId]);

  const href = last
    ? `/watch/${encodeURIComponent(last.type)}/${encodeURIComponent(last.metaId)}?v=${encodeURIComponent(last.videoId)}`
    : fallbackHref;
  return (
    <Link href={href} className="flex items-center gap-2 rounded-md bg-fg px-6 py-2.5 font-semibold text-bg hover:bg-fg/85">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
      {last ? `Nastavi${last.label ? ` (${last.label})` : ""}` : "Gledaj"}
    </Link>
  );
}
