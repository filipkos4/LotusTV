import { Hero } from "@/components/Hero";
import { DramaRow } from "@/components/DramaRow";
import { getDrama, rows } from "@/lib/mock-data";
import type { Drama } from "@/lib/types";

export default function HomePage() {
  const featured = getDrama("love-between-fairy-and-devil")!;
  return (
    <>
      <Hero drama={featured} />
      <div className="relative z-10 -mt-8 space-y-10">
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
