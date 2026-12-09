import { notFound } from "next/navigation";
import { getDrama } from "@/lib/mock-data";
import { Poster } from "@/components/Poster";

export default async function DramaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const drama = getDrama(id);
  if (!drama) notFound();

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pt-28 md:flex-row md:px-8">
      <div className="mx-auto aspect-[2/3] w-56 shrink-0 overflow-hidden rounded-xl ring-1 ring-border">
        <Poster drama={drama} />
      </div>
      <div className="space-y-4">
        <h1 className="text-3xl font-bold md:text-4xl">{drama.title}</h1>
        <p className="text-muted">{drama.year} · {drama.genres.join(" · ")}</p>
        <p className="text-lg">{drama.overview}</p>
        <div className="rounded-lg border border-border bg-surface p-4 text-sm text-muted">
          Glumci, epizode i ocjene dolaze u fazi 2 (TMDB), a player i „Gdje gledati” u fazi 3.
        </div>
      </div>
    </div>
  );
}
