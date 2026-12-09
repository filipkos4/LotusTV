import { siteConfig } from "@/lib/config";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-border px-4 py-10 text-sm text-muted md:px-8">
      <div className="mx-auto max-w-7xl space-y-2">
        <p className="font-semibold text-fg">{siteConfig.name}</p>
        <p>
          Sav video sadržaj dolazi sa službenih kanala nositelja prava ili s licenciranih platformi. {siteConfig.name} ne
          pohranjuje i ne distribuira video datoteke.
        </p>
        <p>Podaci o dramama: TMDB. Ovaj proizvod koristi TMDB API, ali ga TMDB ne podržava niti certificira.</p>
      </div>
    </footer>
  );
}
