import Link from "next/link";
import type { Drama } from "@/lib/types";
import { Poster } from "./Poster";

export function DramaCard({ drama }: { drama: Drama }) {
  return (
    <Link href={`/search?q=${encodeURIComponent(drama.title)}`} className="group block w-36 shrink-0 sm:w-44">
      <div className="aspect-[2/3] overflow-hidden rounded-lg ring-1 ring-border transition duration-300 group-hover:scale-[1.04] group-hover:ring-accent">
        <Poster drama={drama} />
      </div>
      <p className="mt-2 truncate text-sm font-medium">{drama.title}</p>
      <p className="text-xs text-muted">
        {drama.year} · {drama.genres.join(", ")}
      </p>
    </Link>
  );
}
