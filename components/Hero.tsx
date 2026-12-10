import Link from "next/link";
import type { Drama } from "@/lib/types";

export function Hero({ drama }: { drama: Drama }) {
  return (
    <section className="relative flex min-h-[70vh] items-end overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(ellipse at 70% 30%, ${drama.colors[0]}, ${drama.colors[1]} 60%, #0b0b0f)` }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-transparent" />
      <div className="relative mx-auto w-full max-w-7xl px-4 pb-16 md:px-8">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-gold">Izdvojeno</p>
        <h1 className="max-w-2xl text-4xl font-extrabold md:text-6xl">{drama.title}</h1>
        <p className="mt-2 text-sm text-muted">
          {drama.year} · {drama.genres.join(" · ")}
        </p>
        <p className="mt-4 max-w-xl text-base text-fg/90 md:text-lg">{drama.overview}</p>
        <div className="mt-6 flex gap-3">
          <Link href={`/search?q=${encodeURIComponent(drama.title)}`} className="flex items-center gap-2 rounded-md bg-fg px-6 py-2.5 font-semibold text-bg hover:bg-fg/85">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            Gledaj
          </Link>
          <Link href={`/search?q=${encodeURIComponent(drama.title)}`} className="rounded-md bg-surface-2/80 px-6 py-2.5 font-semibold hover:bg-surface-2">
            Više informacija
          </Link>
        </div>
      </div>
    </section>
  );
}
