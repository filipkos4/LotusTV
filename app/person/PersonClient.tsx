"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { getPerson, hasTmdb, img, type PersonCredit } from "@/lib/tmdb";
import { personHref, tvToPoster } from "@/lib/mappers";
import { useAsync } from "@/lib/useAsync";
import { PosterGrid } from "@/components/cards";
import { NoTmdb } from "@/components/NoTmdb";
import { ReadMore } from "@/components/ReadMore";

// talk show, reality, vijesti, dokumentarni: ne ubrajamo u drame
const NOT_DRAMA = [10767, 10764, 10763, 99];

function age(birthday: string) {
  const b = new Date(birthday), n = new Date();
  return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
}

export function PersonClient() {
  const sp = useSearchParams();
  const id = sp.get("id") ?? "";
  const all = sp.get("sve") === "1";
  const { data: p, loading, error } = useAsync(() => (hasTmdb() && /^\d+$/.test(id) ? getPerson(id) : Promise.resolve(null)), [id]);
  useEffect(() => { if (p) document.title = `${p.name} · LotusTV`; }, [p]);

  if (!hasTmdb()) return <NoTmdb />;
  if (loading) {
    return (
      <div className="mx-auto grid max-w-[1600px] animate-pulse gap-8 px-4 pt-28 md:grid-cols-[280px_1fr] md:px-10">
        <div className="mx-auto aspect-[2/3] w-48 rounded-2xl bg-surface-2 md:w-full" />
        <div className="space-y-4"><div className="h-12 w-1/2 rounded bg-surface-2" /><div className="h-32 rounded bg-surface-2" /></div>
      </div>
    );
  }
  if (!p) return <p className="px-4 pt-32 text-center text-muted">Glumac nije pronađen{error ? ` (${error.message})` : ""}.</p>;

  // jedna kartica po seriji, uloga s najviše epizoda
  const byId = new Map<number, PersonCredit>();
  for (const c of p.tv_credits?.cast ?? []) {
    const prev = byId.get(c.id);
    if (!prev || (c.episode_count ?? 0) > (prev.episode_count ?? 0)) byId.set(c.id, c);
  }
  const credits = [...byId.values()].filter((c) => !c.genre_ids?.some((g) => NOT_DRAMA.includes(g)));
  const chinese = credits.filter((c) => c.origin_country?.some((x) => ["CN", "TW", "HK"].includes(x)));
  const shown = (all ? credits : chinese).sort((a, b) => (b.first_air_date ?? "0").localeCompare(a.first_air_date ?? "0"));
  const cjkName = p.also_known_as?.find((n) => /[一-鿿]/.test(n));
  const photos = p.images?.profiles.slice(1, 6) ?? [];

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-[calc(env(safe-area-inset-top)+5rem)] md:px-10 md:pt-28">
      <section className="grid gap-8 md:grid-cols-[280px_1fr]">
        <div className="mx-auto w-48 md:w-full">
          <div className="aspect-[2/3] overflow-hidden rounded-2xl bg-surface-2 shadow-2xl shadow-black/60 ring-1 ring-white/10">
            {p.profile_path && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img(p.profile_path, "h632")} alt={p.name} className="h-full w-full object-cover" />
            )}
          </div>
        </div>
        <div className="animate-fadeup">
          <h1 className="text-center text-4xl font-black tracking-tight md:text-left md:text-6xl">{p.name}</h1>
          {cjkName && <p className="mt-1 text-center text-xl text-fg/70 md:text-left">{cjkName}</p>}
          <div className="mt-4 flex flex-wrap justify-center gap-2 text-sm md:justify-start">
            {p.birthday && (
              <span className="rounded-full bg-white/5 px-3 py-1">🎂 {new Date(p.birthday).toLocaleDateString("hr-HR")} ({age(p.birthday)} god.)</span>
            )}
            {p.place_of_birth && <span className="rounded-full bg-white/5 px-3 py-1">📍 {p.place_of_birth}</span>}
            <span className="rounded-full bg-accent/20 px-3 py-1 text-accent-soft">{chinese.length} kineskih drama</span>
          </div>
          {p.biography && <div className="mt-6 max-w-3xl"><ReadMore text={p.biography} /></div>}
          {photos.length > 0 && (
            <div className="no-scrollbar mt-6 flex gap-3 overflow-x-auto">
              {photos.map((ph) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={ph.file_path} src={img(ph.file_path, "w185")} alt="" loading="lazy" className="h-36 shrink-0 rounded-xl object-cover ring-1 ring-white/10" />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="mt-14">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold md:text-3xl">Drame <span className="text-muted">({shown.length})</span></h2>
          <div className="flex rounded-full bg-white/5 p-1 text-sm">
            <Link href={personHref(p.id)} replace scroll={false} className={`rounded-full px-4 py-1.5 ${!all ? "bg-fg font-semibold text-bg" : "text-muted"}`}>Kineske</Link>
            <Link href={`${personHref(p.id)}&sve=1`} replace scroll={false} className={`rounded-full px-4 py-1.5 ${all ? "bg-fg font-semibold text-bg" : "text-muted"}`}>Sve serije</Link>
          </div>
        </div>
        {shown.length ? <PosterGrid items={shown.map((c) => tvToPoster(c, c.character || undefined))} /> : <p className="text-muted">Nema serija za prikaz.</p>}
      </section>
    </div>
  );
}
