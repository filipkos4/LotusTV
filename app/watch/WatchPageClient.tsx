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
      <div className="animate-pulse">
        <div className="relative h-[45svh] min-h-[300px] bg-gradient-to-b from-surface to-bg">
          <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[560px] flex-col items-center px-5">
            <div className="h-3.5 w-16 rounded bg-white/10" />
            <div className="mt-3 h-8 w-3/4 rounded-lg bg-white/10" />
            <div className="mt-6 h-[52px] w-full rounded-2xl bg-white/10" />
          </div>
        </div>
        <div className="mx-auto max-w-[1400px] space-y-2.5 px-4 pt-9 md:px-10">
          <div className="h-6 w-24 rounded-lg bg-white/10" />
          <div className="h-[104px] rounded-[1.3rem] bg-white/[.05]" />
          <div className="h-[104px] rounded-[1.3rem] bg-white/[.05]" />
        </div>
      </div>
    );

  return (
    <WatchClient
      key={key}
      type={type}
      metaId={metaId}
      videoId={videoId}
      name={info?.name ?? "LotusTV"}
      original={info?.original}
      poster={info?.backdrop}
      seriesPoster={info?.seriesPoster}
      background={info?.background}
      logo={info?.logo}
      label={info?.label}
      episodeTitle={info?.episodeTitle}
      backHref={info?.backHref ?? "/"}
      next={info?.next}
      episodes={info?.episodes}
      pause={info?.pause}
      auto={sp.get("auto") === "1"}
    />
  );
}
