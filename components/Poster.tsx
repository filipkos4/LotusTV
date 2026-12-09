import type { Drama } from "@/lib/types";

/** Poster drame. Dok nema TMDB slika, crta gradijent s naslovom. */
export function Poster({ drama, className = "" }: { drama: Drama; className?: string }) {
  if (drama.posterUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={drama.posterUrl} alt={drama.title} className={`h-full w-full object-cover ${className}`} />;
  }
  return (
    <div
      className={`flex h-full w-full items-end p-3 ${className}`}
      style={{ background: `linear-gradient(160deg, ${drama.colors[0]}, ${drama.colors[1]})` }}
    >
      <span className="text-sm font-bold leading-tight drop-shadow">{drama.title}</span>
    </div>
  );
}
