"use client";

import { useSearchParams } from "next/navigation";
import { resolveWatch } from "@/lib/resolve";
import { useAsync } from "@/lib/useAsync";
import { WatchClient } from "@/components/WatchClient";

export function WatchPageClient() {
  const sp = useSearchParams();
  const type = sp.get("type") ?? "series";
  const metaId = sp.get("id") ?? "";
  const videoId = sp.get("v") ?? metaId;
  const key = `${type}|${metaId}|${videoId}`;
  const { data, loading } = useAsync(
    () => resolveWatch(type, metaId, videoId).catch(() => null).then((info) => ({ key, info })),
    [type, metaId, videoId],
  );
  const info = data?.info;

  // podaci moraju pripadati ovoj epizodi (inače bi auto-start pokrenuo staru epizodu)
  if (loading || data?.key !== key) return <div className="mx-auto mt-24 aspect-video max-w-[1400px] animate-pulse rounded-2xl bg-surface md:mx-10" />;

  return (
    <WatchClient
      key={key}
      type={type}
      metaId={metaId}
      videoId={videoId}
      name={info?.name ?? "LotusTV"}
      poster={info?.backdrop}
      seriesPoster={info?.seriesPoster}
      label={info?.label}
      episodeTitle={info?.episodeTitle}
      backHref={info?.backHref ?? "/"}
      next={info?.next}
      auto={sp.get("auto") === "1"}
    />
  );
}
