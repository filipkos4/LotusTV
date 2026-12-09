import type { Drama } from "@/lib/types";
import { DramaCard } from "./DramaCard";

export function DramaRow({ title, dramas }: { title: string; dramas: Drama[] }) {
  return (
    <section className="mx-auto max-w-7xl space-y-3">
      <h2 className="px-4 text-lg font-semibold md:px-8 md:text-xl">{title}</h2>
      <div className="no-scrollbar flex gap-4 overflow-x-auto px-4 pb-2 md:px-8">
        {dramas.map((d) => (
          <DramaCard key={d.id} drama={d} />
        ))}
      </div>
    </section>
  );
}
