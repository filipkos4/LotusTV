import Link from "next/link";
import type { MetaPreview } from "@/lib/addons/types";

export function titleHref(type: string, id: string) {
  return `/title/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
}

export function MetaCard({ meta }: { meta: MetaPreview }) {
  return (
    <Link href={titleHref(meta.type, meta.id)} className="group block w-36 shrink-0 sm:w-44">
      <div className="aspect-[2/3] overflow-hidden rounded-lg bg-surface-2 ring-1 ring-border transition duration-300 group-hover:scale-[1.04] group-hover:ring-accent">
        {meta.poster ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={meta.poster} alt={meta.name} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-end bg-gradient-to-br from-accent/40 to-surface p-3 text-sm font-bold">{meta.name}</div>
        )}
      </div>
      <p className="mt-2 truncate text-sm font-medium">{meta.name}</p>
      <p className="truncate text-xs text-muted">
        {[meta.releaseInfo, meta.imdbRating && `★ ${meta.imdbRating}`].filter(Boolean).join(" · ")}
      </p>
    </Link>
  );
}

export function MetaRow({ title, items }: { title: string; items: MetaPreview[] }) {
  return (
    <section className="mx-auto max-w-7xl space-y-3">
      <h2 className="px-4 text-lg font-semibold md:px-8 md:text-xl">{title}</h2>
      <div className="no-scrollbar flex gap-4 overflow-x-auto px-4 pb-2 md:px-8">
        {items.map((m) => (
          <MetaCard key={`${m.type}:${m.id}`} meta={m} />
        ))}
      </div>
    </section>
  );
}
