"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FadeImg } from "@/components/FadeImg";
import { selection, tap } from "@/lib/haptics";
import { dramaHref, personHref, titleHref } from "@/lib/mappers";
import { onProgressChange } from "@/lib/progress";
import { computeStats, computeTaste, fmtHours, WEEKDAYS, WEEKDAYS_LONG, type Range, type Taste, type WatchStats } from "@/lib/stats";
import { hasTmdb } from "@/lib/tmdb";

export function StatsClient() {
  const [range, setRange] = useState<Range>(() => new Date().getFullYear());
  const [st, setSt] = useState<WatchStats | null>(null);
  const [taste, setTaste] = useState<Taste | null>(null);

  useEffect(() => {
    const f = () => setSt(computeStats(range));
    f();
    return onProgressChange(f);
  }, [range]);

  const topKey = st?.top.slice(0, 15).map((s) => `${s.metaId}:${Math.round(s.seconds / 600)}`).join("|");
  useEffect(() => {
    if (!st || !hasTmdb()) return setTaste(null);
    let alive = true;
    computeTaste(st.top).then((t) => alive && setTaste(t)).catch(() => alive && setTaste(null));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topKey]);

  const year = new Date().getFullYear();
  const ranges: Range[] = useMemo(() => {
    const ys = new Set<number>([year, ...(st?.years ?? [])]);
    return [...[...ys].sort((a, b) => b - a), "all"];
  }, [st?.years, year]);

  if (!st) return null;
  const empty = st.seconds === 0;
  const fav = st.top[0];

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-28 md:pb-16 pt-[calc(env(safe-area-inset-top)+0.75rem)] md:px-10 md:pt-[calc(env(safe-area-inset-top)+2rem)]">
      <div className="flex items-center gap-2">
        <Link href="/settings/" onClick={() => tap()} className="-ml-1.5 flex items-center gap-0.5 text-[17px] font-medium text-accent-soft active:opacity-60">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
          Profil
        </Link>
      </div>
      <h1 className="mt-3 text-[34px] font-black leading-none tracking-tight md:text-5xl">Statistika</h1>

      <div className="no-scrollbar -mx-4 mt-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
        {ranges.map((r) => (
          <button
            key={String(r)}
            onClick={() => { selection(); setRange(r); }}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[14px] font-bold transition active:scale-95 ${range === r ? "bg-fg text-bg" : "bg-white/[.07] text-fg/80"}`}
          >
            {r === "all" ? "Ukupno" : r}
          </button>
        ))}
      </div>

      {empty ? (
        <div className="py-16 text-center">
          <p className="text-lg font-bold">{range === "all" ? "Još ništa nije pogledano" : `U ${range}. još ništa nije pogledano`}</p>
          <p className="mt-1 text-muted">Statistika se puni sama dok gledaš.</p>
        </div>
      ) : (
        <div className="mt-5 space-y-5 md:grid md:grid-cols-2 md:gap-5 md:space-y-0">
          {/* godišnji pregled */}
          <section className="relative overflow-hidden rounded-[1.6rem] ring-1 ring-white/10 md:col-span-2">
            {taste?.backdrop && <FadeImg src={taste.backdrop} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />}
            <div className="absolute inset-0 bg-[linear-gradient(150deg,color-mix(in_srgb,var(--color-accent)_60%,transparent),rgba(76,29,149,.5)_55%,rgba(8,8,12,.92))]" />
            <div className="relative p-5 md:p-7">
              <p className="text-[13px] font-extrabold uppercase tracking-[0.16em] text-fg/75">{range === "all" ? "Sve dosad" : `Tvoja ${range}.`}</p>
              <p className="mt-2 text-[56px] font-black leading-none tracking-tight tabular-nums md:text-[72px]">{fmtHours(st.seconds).replace(" h", "")}<span className="ml-1.5 text-[24px] font-extrabold text-fg/80">{st.seconds >= 3600 ? "sati" : ""}</span></p>
              <p className="mt-1.5 text-[16px] font-semibold text-fg/80">
                {st.episodes} {plural(st.episodes, "epizoda", "epizode", "epizoda")} · {st.series} {plural(st.series, "serija", "serije", "serija")}
              </p>
              {fav && (
                <Link href={fav.metaId.startsWith("tmdb:") ? dramaHref(Number(fav.metaId.slice(5))) : titleHref("series", fav.metaId)} className="mt-5 flex items-center gap-3 rounded-2xl bg-black/30 p-2.5 backdrop-blur-md active:scale-[0.99]">
                  <span className="h-16 w-11 shrink-0 overflow-hidden rounded-lg bg-white/10">
                    {fav.poster && <FadeImg src={fav.poster} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-extrabold uppercase tracking-wider text-fg/60">Najgledanije</span>
                    <span className="block truncate text-[17px] font-extrabold">{fav.name}</span>
                    <span className="block text-[13px] font-semibold text-fg/60">{fmtHours(fav.seconds)} · {fav.eps} ep</span>
                  </span>
                </Link>
              )}
              {taste && taste.genres[0] && (
                <p className="mt-3 text-[14px] font-semibold text-fg/75">
                  Omiljeni žanr: <span className="font-extrabold text-fg">{taste.genres[0].name}</span>
                  {taste.actors[0] && <> · Najčešće gledaš: <span className="font-extrabold text-fg">{taste.actors[0].name}</span></>}
                </p>
              )}
            </div>
          </section>

          {/* brojke */}
          <section className="grid grid-cols-2 gap-2.5 md:col-span-2 md:grid-cols-4">
            <Tile value={st.activeDays} label={plural(st.activeDays, "dan gledanja", "dana gledanja", "dana gledanja")} />
            <Tile value={st.longestStreak} label={`${plural(st.longestStreak, "dan", "dana", "dana")} zaredom`} />
            <Tile value={st.completed} label={plural(st.completed, "završena serija", "završene serije", "završenih serija")} />
            <Tile value={st.bestDay ? fmtHours(st.bestDay.seconds) : "—"} label={st.bestDay ? `rekord, ${fmtDate(st.bestDay.date)}` : "rekord u danu"} />
          </section>

          <Card title={range === "all" ? "Zadnjih 12 mjeseci" : "Po mjesecima"}>
            <Bars data={st.months.map((m) => ({ label: m.label, title: m.full, value: m.seconds }))} />
          </Card>

          <Card title="Kad gledaš" note={insight(st)}>
            <Bars data={st.weekdays.map((v, i) => ({ label: WEEKDAYS[i], title: WEEKDAYS_LONG[i], value: v }))} />
            <div className="mt-4 grid grid-cols-4 gap-1.5">
              {st.dayparts.map((d) => {
                const max = Math.max(...st.dayparts.map((x) => x.seconds));
                const on = d.seconds === max && max > 0;
                return (
                  <div key={d.label} className={`rounded-xl px-2 py-2 text-center ${on ? "bg-accent/20" : "bg-white/[.05]"}`}>
                    <p className={`text-[12px] font-bold ${on ? "text-accent-soft" : "text-muted"}`}>{d.label}</p>
                    <p className="text-[14px] font-extrabold tabular-nums">{st.seconds ? Math.round((d.seconds / st.seconds) * 100) : 0}%</p>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card title="Najgledanije serije">
            <ol className="space-y-3">
              {st.top.slice(0, 5).map((s, i) => (
                <li key={s.metaId} className="flex items-center gap-3">
                  <span className="w-4 text-center text-[15px] font-black text-muted tabular-nums">{i + 1}</span>
                  <span className="h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-white/10">
                    {s.poster && <FadeImg src={s.poster} alt="" loading="lazy" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{s.name}</span>
                      <span className="shrink-0 text-[13px] font-semibold text-muted tabular-nums">{fmtHours(s.seconds)}</span>
                    </span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/[.07]">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${(s.seconds / st.top[0].seconds) * 100}%` }} />
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </Card>

          <Card title="Omiljeni žanrovi">
            {!taste ? (
              <p className="text-[14px] text-muted">{hasTmdb() ? "Računam…" : "Treba TMDB ključ."}</p>
            ) : (
              <div className="space-y-3">
                {taste.genres.map((g) => (
                  <div key={g.id}>
                    <div className="flex items-baseline justify-between text-[14px]">
                      <span className="font-bold">{g.name}</span>
                      <span className="font-semibold text-muted tabular-nums">{fmtHours(g.seconds)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[.07]">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${(g.seconds / taste.genres[0].seconds) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {taste && taste.actors.length > 0 && (
            <section className="md:col-span-2">
              <h2 className="mb-3 text-[20px] font-black tracking-tight">Glumci koje najčešće gledaš</h2>
              <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 md:mx-0 md:px-0">
                {taste.actors.map((a) => (
                  <Link key={a.id} href={personHref(a.id)} onClick={() => tap()} className="w-[5.5rem] shrink-0 text-center active:scale-95">
                    <span className="mx-auto block h-[5.5rem] w-[5.5rem] overflow-hidden rounded-full bg-white/10 ring-1 ring-white/10">
                      {a.photo && <FadeImg src={a.photo} alt="" loading="lazy" className="h-full w-full object-cover" />}
                    </span>
                    <span className="mt-2 block line-clamp-2 text-[13px] font-bold leading-tight">{a.name}</span>
                    <span className="block text-[12px] font-semibold text-muted">{a.series.length} {plural(a.series.length, "serija", "serije", "serija")}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <p className="text-center text-[12px] text-muted/80 md:col-span-2">
            Računa se iz povijesti gledanja (i sa sinkroniziranih uređaja). Epizoda se broji u danu kad je zadnji put gledana.
          </p>
        </div>
      )}
    </div>
  );
}

function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}

function fmtDate(k: string) {
  const [, m, d] = k.split("-");
  return `${Number(d)}.${Number(m)}.`;
}

function insight(st: WatchStats) {
  if (!st.seconds) return undefined;
  const wd = st.weekdays.indexOf(Math.max(...st.weekdays));
  const dp = st.dayparts.reduce((a, b) => (b.seconds > a.seconds ? b : a));
  const when = { Jutro: "ujutro", Popodne: "popodne", Večer: "navečer", Noć: "noću" }[dp.label];
  return `Najviše gledaš ${WEEKDAYS_LONG[wd]}, ${when}.`;
}

function Tile({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="rounded-2xl bg-[#141419] px-4 py-3.5 ring-1 ring-white/[.06]">
      <p className="text-[26px] font-black leading-none tabular-nums">{value}</p>
      <p className="mt-1.5 text-[13px] font-semibold leading-tight text-muted">{label}</p>
    </div>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[1.4rem] bg-[#141419] p-4 ring-1 ring-white/[.06] md:p-5">
      <h2 className="text-[18px] font-black tracking-tight">{title}</h2>
      {note && <p className="mt-0.5 text-[13px] font-semibold text-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Stupci (jedna serija podataka): najveći je označen vrijednošću, dodir pokaže vrijednost bilo kojeg */
function Bars({ data }: { data: { label: string; title: string; value: number }[] }) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  const top = data.findIndex((d) => d.value === max);
  const shown = sel ?? (data[top]?.value ? top : null);
  return (
    <div>
      <p className="h-5 text-[13px] font-semibold text-muted">
        {shown !== null && data[shown] ? (
          <><span className="font-extrabold text-fg tabular-nums">{fmtHours(data[shown].value)}</span> · {data[shown].title}{sel === null ? " (najviše)" : ""}</>
        ) : " "}
      </p>
      <div className="relative mt-2 h-32">
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-white/[.08]" />
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-white/[.08]" />
        <div className="absolute inset-0 flex items-end gap-[3px] border-b border-white/15">
          {data.map((d, i) => (
            <button
              key={i}
              aria-label={`${d.title}: ${fmtHours(d.value)}`}
              onClick={() => { selection(); setSel(sel === i ? null : i); }}
              onMouseEnter={() => setSel(i)}
              onMouseLeave={() => setSel(null)}
              className="group flex h-full flex-1 items-end"
            >
              <span
                className={`block w-full rounded-t-[4px] transition-colors ${shown === i ? "bg-accent" : "bg-accent/45 group-hover:bg-accent/70"}`}
                style={{ height: d.value ? `${Math.max(3, (d.value / max) * 100)}%` : "0%" }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex gap-[3px]">
        {data.map((d, i) => (
          <span key={i} className={`flex-1 text-center text-[10px] font-bold ${shown === i ? "text-fg" : "text-muted"}`}>{d.label}</span>
        ))}
      </div>
    </div>
  );
}
