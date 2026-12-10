"use client";

import { useState } from "react";

export function ReadMore({ text, lines = 4 }: { text: string; lines?: number }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 320;
  return (
    <div>
      <p className={`whitespace-pre-line leading-relaxed text-fg/85 md:text-lg ${!open && long ? "line-clamp-[var(--l)]" : ""}`} style={{ ["--l" as string]: lines }}>
        {text}
      </p>
      {long && (
        <button onClick={() => setOpen((v) => !v)} className="mt-1 text-sm font-semibold text-accent-soft hover:underline">
          {open ? "Prikaži manje" : "Pročitaj više"}
        </button>
      )}
    </div>
  );
}
