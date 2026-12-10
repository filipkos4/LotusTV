import { notFound } from "next/navigation";
import { resolveWatch } from "@/lib/resolve";
import { WatchClient } from "./WatchClient";

export const dynamic = "force-dynamic";

export default async function WatchPage({ params, searchParams }: { params: Promise<{ type: string; id: string }>; searchParams: Promise<{ v?: string }> }) {
  const { type: rawType, id: rawId } = await params;
  const type = decodeURIComponent(rawType);
  const metaId = decodeURIComponent(rawId);
  const videoId = (await searchParams).v ?? metaId;
  const info = await resolveWatch(type, metaId, videoId);
  if (!info) notFound();

  return (
    <WatchClient
      type={type}
      metaId={metaId}
      videoId={videoId}
      name={info.name}
      poster={info.backdrop}
      label={info.label}
      episodeTitle={info.episodeTitle}
      backHref={info.backHref}
      next={info.next}
    />
  );
}
