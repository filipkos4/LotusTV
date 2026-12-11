"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getPerson, hasTmdb, img, type PersonCredit } from "@/lib/tmdb";
import { dramaHref, personHref, tvToPoster } from "@/lib/mappers";
import { FadeImg } from "@/components/FadeImg";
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
  const [view, setView] = useState<"time" | "grid">("time");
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

  const top = [...credits].sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0))[0];
  const bg = img(top?.backdrop_path, "w1280");
  // vremenska crta: serije grupirane po godini
  const years = new Map<string, PersonCredit[]>();
  for (const c of shown) {
    const y = c.first_air_date?.slice(0, 4) || "Uskoro";
    years.set(y, [...(years.get(y) ?? []), c]);
  }

  return (
    <div className="relative">
      {/* zamućena pozadina od najpoznatije serije */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[70vh] overflow-hidden">
        {bg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bg} alt="" className="h-full w-full scale-110 object-cover opacity-45 blur-2xl" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-bg/30 via-bg/70 to-bg" />
      </div>

      <div className="mx-auto max-w-[1600px] px-4 pt-[calc(env(safe-area-inset-top)+4.5rem)] md:px-10 md:pt-[calc(env(safe-area-inset-top)+3rem)]">
        <section className="flex flex-col items-center text-center md:flex-row md:items-end md:gap-8 md:text-left">
          <div className="h-40 w-40 shrink-0 overflow-hidden rounded-full bg-surface-2 shadow-2xl shadow-black/60 ring-4 ring-white/10 md:h-52 md:w-52">
            {p.profile_path && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img(p.profile_path, "h632")} alt={p.name} className="h-full w-full object-cover" />
            )}
          </div>
          <div className="mt-5 animate-fadeup md:mt-0 md:pb-3">
            <h1 className="text-[2.4rem] font-black leading-tight tracking-tight md:text-6xl">{p.name}</h1>
            {cjkName && <p className="mt-0.5 text-lg font-medium text-fg/60">{cjkName}</p>}
            <div className="mt-4 grid grid-cols-3 gap-2 md:flex md:gap-3">
              {[
                [String(chinese.length), "kineskih drama"],
                [p.birthday ? `${age(p.birthday)}` : "—", "godina"],
                [shown[shown.length - 1]?.first_air_date?.slice(0, 4) ?? "—", "prva uloga"],
              ].map(([v, l]) => (
                <div key={l} className="rounded-2xl bg-white/[.06] px-4 py-2.5 ring-1 ring-white/10">
                  <p className="text-xl font-black tabular-nums">{v}</p>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-fg/50">{l}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-6">
            {p.biography && (
              <div className="max-w-3xl text-[15px] leading-relaxed text-fg/80">
                <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wider text-fg/45">Biografija</h2>
                <ReadMore text={p.biography} />
              </div>
            )}
            {(p.place_of_birth || p.birthday) && (
              <p className="text-[14px] text-fg/55">
                {p.birthday && <>Rođen/a {new Date(p.birthday).toLocaleDateString("hr-HR", { day: "numeric", month: "long", year: "numeric" })}</>}
                {p.place_of_birth && <> · {p.place_of_birth}</>}
              </p>
            )}
          </div>
          {photos.length > 0 && (
            <div className="no-scrollbar flex gap-2.5 overflow-x-auto lg:grid lg:grid-cols-3 lg:overflow-visible">
              {photos.map((ph) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={ph.file_path} src={img(ph.file_path, "w185")} alt="" loading="lazy" className="aspect-[2/3] h-36 shrink-0 rounded-xl object-cover ring-1 ring-white/10 lg:h-auto lg:w-full" />
              ))}
            </div>
          )}
        </div>

        <section className="mt-12">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[22px] font-extrabold tracking-tight md:text-3xl">Drame <span className="text-fg/40">{shown.length}</span></h2>
            <div className="flex gap-2">
              <div className="flex rounded-full bg-white/[.06] p-1 text-[13px] font-semibold ring-1 ring-white/10">
                <Link href={personHref(p.id)} replace scroll={false} className={`rounded-full px-3.5 py-1.5 ${!all ? "bg-fg text-bg" : "text-fg/60"}`}>Kineske</Link>
                <Link href={`${personHref(p.id)}&sve=1`} replace scroll={false} className={`rounded-full px-3.5 py-1.5 ${all ? "bg-fg text-bg" : "text-fg/60"}`}>Sve</Link>
              </div>
              <div className="flex rounded-full bg-white/[.06] p-1 ring-1 ring-white/10">
                {(["time", "grid"] as const).map((v) => (
                  <button key={v} onClick={() => setView(v)} aria-label={v === "time" ? "Vremenska crta" : "Mreža"} className={`rounded-full px-2.5 py-1.5 ${view === v ? "bg-fg text-bg" : "text-fg/60"}`}>
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                      {v === "time" ? <path d="M6 4v16M6 7h12M6 12h9M6 17h11" /> : <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />}
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          </div>
          {!shown.length ? (
            <p className="text-muted">Nema serija za prikaz.</p>
          ) : view === "grid" ? (
            <PosterGrid items={shown.map((c) => tvToPoster(c, c.character || undefined))} />
          ) : (
            <ol className="relative ml-2 border-l-2 border-white/10 pl-6 md:ml-3">
              {[...years.entries()].map(([y, list]) => (
                <li key={y} className="relative pb-8 last:pb-2">
                  <span className="absolute -left-[33px] top-1 flex h-4 w-4 items-center justify-center rounded-full bg-bg ring-2 ring-accent"><span className="h-1.5 w-1.5 rounded-full bg-accent" /></span>
                  <p className="mb-3 text-[15px] font-black tracking-tight text-fg/90">{y}</p>
                  <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                    {list.map((c) => (
                      <Link key={c.id} href={dramaHref(c.id)} className="flex items-center gap-3 rounded-2xl bg-white/[.04] p-2 ring-1 ring-white/[.07] transition hover:bg-white/[.08] active:scale-[.98]">
                        <div className="h-[72px] w-12 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                          {c.poster_path && <FadeImg src={img(c.poster_path, "w185")} alt="" loading="lazy" className="h-full w-full object-cover" />}
                        </div>
                        <div className="min-w-0">
                          <p className="line-clamp-1 text-[15px] font-bold">{c.name}</p>
                          {c.character && <p className="line-clamp-1 text-[13px] text-fg/55">kao {c.character}</p>}
                          {c.vote_count && c.vote_count >= 5 ? <p className="text-[12px] font-bold text-gold">★ {c.vote_average?.toFixed(1)}</p> : null}
                        </div>
                      </Link>
                    ))}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
