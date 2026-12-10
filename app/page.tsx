import { HeroCarousel, type HeroSlide } from "@/components/HeroCarousel";
import { Rail } from "@/components/Rail";
import { PosterCard } from "@/components/cards";
import { ContinueWatching } from "@/components/ContinueWatching";
import { NoTmdb } from "@/components/NoTmdb";
import { homeCatalogs } from "@/lib/addons/catalog";
import { getTv, hasTmdb, homeRows, img, TV_GENRES } from "@/lib/tmdb";
import { dramaHref, metaToPoster, tvToPoster } from "@/lib/mappers";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [rows, catalogs] = await Promise.all([
    hasTmdb() ? homeRows().catch(() => []) : Promise.resolve([]),
    homeCatalogs().catch(() => []),
  ]);

  // Hero: 6 najpopularnijih s pozadinskom slikom, s logom i prijevodom opisa
  const top = (rows[0]?.items ?? []).filter((t) => t.backdrop_path).slice(0, 6);
  const details = await Promise.allSettled(top.map((t) => getTv(t.id)));
  const slides: HeroSlide[] = top.map((t, i) => {
    const d = details[i].status === "fulfilled" ? (details[i] as PromiseFulfilledResult<Awaited<ReturnType<typeof getTv>>>).value : null;
    return {
      href: dramaHref(t.id),
      title: t.name,
      backdrop: img(t.backdrop_path, "original"),
      logo: img(d?.logo, "w500"),
      overview: d?.overview ?? t.overview,
      year: t.first_air_date?.slice(0, 4),
      rating: t.vote_average,
      genres: (t.genre_ids ?? []).slice(0, 3).map((g) => TV_GENRES[g]).filter(Boolean),
    };
  });

  return (
    <>
      {slides.length > 0 ? <HeroCarousel slides={slides} /> : <div className="h-20" />}
      {!hasTmdb() && <NoTmdb />}
      <div className={`relative z-10 space-y-10 md:space-y-14 ${slides.length ? "-mt-10" : "mt-6"}`}>
        <ContinueWatching />
        {rows.map((r) => (
          <Rail key={r.title} title={r.title}>
            {r.items.map((t) => <PosterCard key={t.id} item={tvToPoster(t)} />)}
          </Rail>
        ))}
        {catalogs.map((c) => (
          <Rail key={c.title} title={c.title}>
            {c.items.map((m) => <PosterCard key={m.id} item={metaToPoster(m)} />)}
          </Rail>
        ))}
      </div>
    </>
  );
}
