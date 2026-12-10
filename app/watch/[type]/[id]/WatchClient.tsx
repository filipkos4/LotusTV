"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AddonResult, Stream, Subtitle } from "@/lib/addons/types";
import { browserWarning, playKind, quality, sortStreams, type Quality } from "@/lib/streams";
import { readProgress, saveProgress } from "@/lib/progress";
import { Player } from "@/components/Player";

interface Props {
  type: string;
  metaId: string;
  videoId: string;
  name: string;
  poster?: string;
  label?: string;
  episodeTitle?: string;
  backHref: string;
  next?: { videoId: string; label: string };
}

type Entry = { stream: Stream; addon: string; key: string };
const BINGE_KEY = "lotus:binge";

const watchHref = (type: string, metaId: string, videoId: string) =>
  `/watch/${encodeURIComponent(type)}/${encodeURIComponent(metaId)}?v=${encodeURIComponent(videoId)}`;

export function WatchClient(p: Props) {
  const router = useRouter();
  const [groups, setGroups] = useState<AddonResult<Stream>[] | null>(null);
  const [selected, setSelected] = useState<Entry | null>(null);
  const [subs, setSubs] = useState<Subtitle[]>([]);
  const [filter, setFilter] = useState<Quality | "all">("all");

  // 1) dohvati izvore iz svih addona
  useEffect(() => {
    setGroups(null);
    setSelected(null);
    fetch(`/api/streams?type=${encodeURIComponent(p.type)}&id=${encodeURIComponent(p.videoId)}`)
      .then((r) => r.json())
      .then((g: AddonResult<Stream>[]) => setGroups(Array.isArray(g) ? g : []))
      .catch(() => setGroups([]));
  }, [p.type, p.videoId]);

  const entries: Entry[] = useMemo(
    () =>
      sortStreams(
        (groups ?? []).flatMap((g) => g.items.map((s, i) => ({ stream: s, addon: g.addon, key: `${g.addonId}#${i}` }))),
      ),
    [groups],
  );

  // 2) binge: ako je prošla epizoda gledana iz iste "bingeGroup", automatski je odaberi
  useEffect(() => {
    if (!entries.length || selected) return;
    const bg = sessionStorage.getItem(BINGE_KEY);
    const match = bg && entries.find((e) => e.stream.behaviorHints?.bingeGroup === bg && playKind(e.stream) === "direct");
    if (match) setSelected(match);
  }, [entries, selected]);

  // 3) titlovi: addoni + titlovi iz samog streama (s imenom datoteke za bolje podudaranje)
  useEffect(() => {
    const extra = new URLSearchParams({ type: p.type, id: p.videoId });
    const bh = selected?.stream.behaviorHints;
    if (bh?.filename) extra.set("filename", bh.filename);
    if (bh?.videoSize) extra.set("videoSize", String(bh.videoSize));
    fetch(`/api/subtitles?${extra}`)
      .then((r) => r.json())
      .then((g: AddonResult<Subtitle>[]) => {
        const fromAddons = Array.isArray(g) ? g.flatMap((x) => x.items) : [];
        setSubs([...(selected?.stream.subtitles ?? []), ...fromAddons]);
      })
      .catch(() => setSubs(selected?.stream.subtitles ?? []));
  }, [p.type, p.videoId, selected]);

  const choose = (e: Entry) => {
    const kind = playKind(e.stream);
    if (kind === "external") return window.open(e.stream.externalUrl, "_blank", "noopener");
    if (kind === "torrent") return;
    if (e.stream.behaviorHints?.bingeGroup) sessionStorage.setItem(BINGE_KEY, e.stream.behaviorHints.bingeGroup);
    setSelected(e);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startAt = useMemo(() => readProgress()[p.videoId]?.time ?? 0, [p.videoId]);

  const onProgress = useCallback(
    (time: number, duration: number) =>
      saveProgress({
        videoId: p.videoId, metaId: p.metaId, type: p.type, name: p.name, poster: p.poster,
        label: p.label, time, duration, updatedAt: Date.now(),
      }),
    [p.videoId, p.metaId, p.type, p.name, p.poster, p.label],
  );

  const onEnded = useCallback(() => {
    if (p.next) router.push(watchHref(p.type, p.metaId, p.next.videoId));
  }, [p.next, p.type, p.metaId, router]);

  const shown = entries.filter((e) => filter === "all" || quality(e.stream) === filter);
  const qualities = [...new Set(entries.map((e) => quality(e.stream)))];
  const failed = (groups ?? []).filter((g) => g.error);

  return (
    <div className="mx-auto max-w-[1400px] px-4 pt-[calc(env(safe-area-inset-top)+4.5rem)] md:px-10 md:pt-24">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
        <Link href={p.backHref} className="text-xl font-black tracking-tight hover:text-accent-soft md:text-3xl">
          {p.name}
        </Link>
        {p.label && <span className="text-muted">{p.label}{p.episodeTitle ? ` · ${p.episodeTitle}` : ""}</span>}
        {p.next && (
          <Link href={watchHref(p.type, p.metaId, p.next.videoId)} className="ml-auto rounded-full bg-white/10 px-4 py-1.5 text-sm font-medium hover:bg-white/20">
            Sljedeća: {p.next.label} →
          </Link>
        )}
      </div>

      {selected ? (
        <Player
          key={selected.key}
          stream={selected.stream}
          subtitles={subs}
          title={`${p.name}${p.label ? ` ${p.label}` : ""}`}
          startAt={startAt}
          onProgress={onProgress}
          onEnded={onEnded}
        />
      ) : (
        <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl bg-surface ring-1 ring-white/10">
          {p.poster && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.poster} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
          )}
          <p className="relative text-lg text-muted">{groups === null ? "Tražim izvore u addonima…" : "Odaberi izvor ispod"}</p>
        </div>
      )}

      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-lg font-semibold">Izvori {groups && <span className="text-muted">({entries.length})</span>}</h2>
          {qualities.length > 1 &&
            (["all", ...qualities] as const).map((q) => (
              <button
                key={q}
                onClick={() => setFilter(q)}
                className={`rounded-full px-3 py-1 text-xs ${filter === q ? "bg-fg text-bg font-semibold" : "bg-surface-2 hover:bg-border"}`}
              >
                {q === "all" ? "Sve" : q === "?" ? "Ostalo" : q}
              </button>
            ))}
        </div>

        {groups !== null && entries.length === 0 && (
          <div className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">
            Nijedan addon nije vratio izvor za ovu epizodu.{" "}
            <Link href="/addons" className="text-accent-soft underline">Provjeri addone</Link> (npr. je li AIOStreams instaliran i uključen).
          </div>
        )}

        <ul className="grid gap-2 md:grid-cols-2">
          {shown.map((e) => {
            const kind = playKind(e.stream);
            const warn = browserWarning(e.stream);
            const active = selected?.key === e.key;
            return (
              <li key={e.key}>
                <button
                  onClick={() => choose(e)}
                  disabled={kind === "torrent"}
                  className={`flex w-full gap-3 rounded-xl border p-3 text-left transition ${
                    active ? "border-accent bg-accent/10" : "border-white/5 bg-surface hover:border-white/20"
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <span className="w-14 shrink-0 rounded bg-surface-2 py-1 text-center text-xs font-bold">
                    {quality(e.stream) === "?" ? "—" : quality(e.stream)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block whitespace-pre-line text-sm font-medium">{e.stream.name ?? e.addon}</span>
                    {(e.stream.title ?? e.stream.description) && (
                      <span className="mt-0.5 block whitespace-pre-line text-xs text-muted line-clamp-4">
                        {e.stream.title ?? e.stream.description}
                      </span>
                    )}
                    <span className="mt-1 block text-[11px] text-muted">
                      {e.addon}
                      {kind === "torrent" && " · Torrent bez debrida: u AIOStreamsu uključi debrid servis"}
                      {kind === "external" && " · Otvara se na vanjskoj stranici"}
                      {kind === "youtube" && " · YouTube"}
                    </span>
                    {warn && <span className="mt-1 block text-[11px] text-gold">⚠ {warn}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {failed.length > 0 && (
          <p className="mt-4 text-xs text-muted">
            Nisu odgovorili: {failed.map((f) => `${f.addon} (${f.error})`).join(", ")}
          </p>
        )}
      </section>
    </div>
  );
}
