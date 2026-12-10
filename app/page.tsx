import { Hero } from "@/components/Hero";
import { DramaRow } from "@/components/DramaRow";
import { MetaRow } from "@/components/MetaCard";
import { ContinueWatching } from "@/components/ContinueWatching";
import { homeCatalogs } from "@/lib/addons/catalog";
import { getDrama, rows } from "@/lib/mock-data";
import type { Drama } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const featured = getDrama("love-between-fairy-and-devil")!;
  const catalogs = await homeCatalogs().catch(() => []);
  return (
    <>
      <Hero drama={featured} />
      <div className="relative z-10 -mt-8 space-y-10">
        <ContinueWatching />
        {catalogs.map((c) => (
          <MetaRow key={c.title} title={c.title} items={c.items} />
        ))}
        {rows.map((row) => (
          <DramaRow
            key={row.title}
            title={row.title}
            dramas={row.ids.map(getDrama).filter((d): d is Drama => Boolean(d))}
          />
        ))}
      </div>
    </>
  );
}
