"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PersonCard, PosterCard, PosterGrid, type PersonItem, type PosterItem } from "@/components/cards";
import { Rail } from "@/components/Rail";
import { search } from "@/lib/addons/catalog";
import { hasTmdb, img, searchPeople, searchTv } from "@/lib/tmdb";
import { metaToPoster, personHref, tvToPoster } from "@/lib/mappers";

type Result = { dramas: PosterItem[]; people: PersonItem[]; addons: { title: string; items: PosterItem[] }[] };

async function runSearch(q: string): Promise<Result> {
  const tmdb = hasTmdb();
  const [tv, people, addons] = await Promise.all([
    tmdb ? searchTv(q).catch(() => []) : [],
    tmdb ? searchPeople(q).catch(() => []) : [],
    // bez TMDB-a pretražujemo kroz addone (Cinemeta…)
    tmdb ? Promise.resolve([]) : search(q).catch(() => []),
  ]);
  return {
    dramas: tv.map((t) => tvToPoster(t)),
    people: people.slice(0, 20).map((p) => ({ href: personHref(p.id), name: p.name, photo: img(p.profile_path, "w185") })),
    addons: addons.map((g) => ({ title: g.title, items: g.items.map(metaToPoster) })),
  };
}

export function SearchClient() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [input, setInput] = useState(q);
  const [res, setRes] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!q) return setRes(null);
    setLoading(true);
    runSearch(q)
      .then(setRes)
      .catch(() => setRes({ dramas: [], people: [], addons: [] }))
      .finally(() => setLoading(false));
  }, [q]);

  // pretraga dok tipkaš
  const onChange = (v: string) => {
    setInput(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => router.replace(`/search/?q=${encodeURIComponent(v.trim())}`), 400);
  };

  const empty = res && !res.dramas.length && !res.people.length && !res.addons.length;

  return (
    <div className="space-y-10">
      <div className="mx-auto max-w-[1600px] px-4 md:px-10">
        <div className="relative">
          <svg viewBox="0 0 24 24" className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4-4" />
          </svg>
          <input
            autoFocus
            value={input}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Drame, glumci…"
            className="w-full rounded-2xl border border-white/10 bg-surface py-4 pl-12 pr-4 text-lg outline-none transition focus:border-accent/70 focus:bg-surface-2"
          />
        </div>
      </div>
      {loading && <p className="mx-auto max-w-[1600px] px-4 text-muted md:px-10">Tražim…</p>}
      {!loading && empty && <p className="mx-auto max-w-[1600px] px-4 text-muted md:px-10">Nema rezultata za „{q}”.</p>}
      {!loading && res && (
        <>
          {res.people.length > 0 && (
            <Rail title="Glumci">{res.people.map((p) => <PersonCard key={p.href} p={p} />)}</Rail>
          )}
          {res.dramas.length > 0 && (
            <section className="mx-auto max-w-[1600px] px-4 md:px-10">
              <h2 className="mb-4 text-lg font-bold md:text-2xl">Drame</h2>
              <PosterGrid items={res.dramas} />
            </section>
          )}
          {res.addons.map((g) => (
            <Rail key={g.title} title={g.title}>{g.items.map((m) => <PosterCard key={m.href} item={m} />)}</Rail>
          ))}
        </>
      )}
    </div>
  );
}
