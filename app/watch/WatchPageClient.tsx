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
  if (loading || data?.key !== key)
    return (
      <div className="mx-auto max-w-[1400px] animate-pulse px-4 pt-[calc(env(safe-area-inset-top)+4.5rem)] md:px-10 md:pt-[calc(env(safe-area-inset-top)+2rem)]">
        <div className="mb-3 h-7 w-1/2 max-w-sm rounded-lg bg-surface-2" />
        <div className="aspect-video rounded-2xl bg-surface md:rounded-3xl" />
      </div>
    );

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
      episodes={info?.episodes}
      auto={sp.get("auto") === "1"}
    />
  );
}
