"use client";

import { useEffect, useState } from "react";
import { setTmdbKey, testTmdb, tmdbKey } from "@/lib/tmdb";

export function TmdbKeyForm() {
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<"idle" | "checking" | "ok" | "bad">("idle");

  useEffect(() => {
    const k = tmdbKey();
    if (k) { setValue(k); setStatus("ok"); }
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTmdbKey(value);
    if (!value.trim()) return setStatus("idle");
    setStatus("checking");
    setStatus((await testTmdb()) ? "ok" : "bad");
  }

  return (
    <form onSubmit={save} className="mt-4 space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="password"
          value={value}
          onChange={(e) => { setValue(e.target.value); setStatus("idle"); }}
          placeholder="API Read Access Token (eyJ…)"
          autoComplete="off"
          className="flex-1 rounded-xl border border-white/10 bg-surface px-4 py-3 outline-none focus:border-accent/70"
        />
        <button className="rounded-full bg-fg px-6 py-3 font-bold text-bg">Spremi</button>
      </div>
      <p className="text-sm">
        {status === "checking" && <span className="text-muted">Provjeravam…</span>}
        {status === "ok" && <span className="text-green-400">✓ TMDB radi</span>}
        {status === "bad" && <span className="text-accent-soft">Ključ ne radi. Provjeri je li ispravno kopiran.</span>}
        {status === "idle" && (
          <span className="text-muted">Besplatno: themoviedb.org → Settings → API → „API Read Access Token”.</span>
        )}
      </p>
    </form>
  );
}
