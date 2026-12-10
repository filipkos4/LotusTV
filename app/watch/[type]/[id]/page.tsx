import { notFound } from "next/navigation";
import { getMeta } from "@/lib/addons/catalog";
import { WatchClient } from "./WatchClient";

export const dynamic = "force-dynamic";

export default async function WatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ type: string; id: string }>;
  searchParams: Promise<{ v?: string }>;
}) {
  const { type: rawType, id: rawId } = await params;
  const type = decodeURIComponent(rawType);
  const metaId = decodeURIComponent(rawId);
  const videoId = (await searchParams).v ?? metaId;
  const meta = await getMeta(type, metaId);
  if (!meta) notFound();

  // epizode poredane: sezone 1..n, "posebno" (0) na kraju
  const eps = (meta.videos ?? [])
    .filter((v) => v.episode !== undefined)
    .sort((a, b) => ((a.season || 999) - (b.season || 999)) || (a.episode ?? 0) - (b.episode ?? 0));
  const idx = eps.findIndex((v) => v.id === videoId);
  const current = idx >= 0 ? eps[idx] : undefined;
  const next = idx >= 0 ? eps[idx + 1] : undefined;
  const label = current ? `S${current.season} E${current.episode}` : undefined;
  const epTitle = current ? (current.name ?? current.title) : undefined;

  return (
    <WatchClient
      type={type}
      metaId={meta.id}
      videoId={videoId}
      name={meta.name}
      poster={meta.background ?? meta.poster}
      label={label}
      episodeTitle={epTitle && !/^episode \d+$/i.test(epTitle) ? epTitle : undefined}
      next={next ? { videoId: next.id, label: `S${next.season} E${next.episode}` } : undefined}
    />
  );
}
