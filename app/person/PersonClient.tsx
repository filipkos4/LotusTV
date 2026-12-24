"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { getPerson, hasTmdb, img, type PersonCredit } from "@/lib/tmdb";
import { dramaHref, personHref } from "@/lib/mappers";
import { useNativeScreen, type ScreenAction } from "@/lib/nativeScreen";
import { goBack } from "@/lib/navTrail";
import { plural } from "@/lib/plural";
import { useSettings } from "@/lib/settings";
import { useAsync } from "@/lib/useAsync";
import { NoTmdb } from "@/components/NoTmdb";
import { PageSkeleton } from "@/components/Skeleton";

// Stranica glumca: podatke skuplja JS, crta ih nativni (SwiftUI) ekran (PersonViews.swift)

// talk show, reality, vijesti, dokumentarni: ne ubrajamo u drame
const NOT_DRAMA = [10767, 10764, 10763, 99];

function age(birthday: string) {
  const b = new Date(birthday), n = new Date();
  return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
}

function buildState(p: Awaited<ReturnType<typeof getPerson>>, all: boolean, accent: string) {
  // jedna kartica po seriji, uloga s najviše epizoda
  const byId = new Map<number, PersonCredit>();
  for (const c of p.tv_credits?.cast ?? []) {
    const prev = byId.get(c.id);
    if (!prev || (c.episode_count ?? 0) > (prev.episode_count ?? 0)) byId.set(c.id, c);
  }
  const credits = [...byId.values()]
    .filter((c) => !c.genre_ids?.some((g) => NOT_DRAMA.includes(g)))
    // bez datuma = najavljeno, ide na početak
    .sort((a, b) => (b.first_air_date || "9").localeCompare(a.first_air_date || "9"));
  const chinese = credits.filter((c) => c.origin_country?.some((x) => ["CN", "TW", "HK"].includes(x)));
  const years = age(p.birthday ?? "");
  const first = credits.map((c) => c.first_air_date?.slice(0, 4)).filter(Boolean).pop();
  const top = [...credits].sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0)).find((c) => c.backdrop_path);
  return {
    id: p.id,
    name: p.name,
    original: p.also_known_as?.find((n) => /[一-鿿]/.test(n)) ?? null,
    photo: img(p.profile_path, "h632") ?? null,
    backdrop: img(top?.backdrop_path, "w780") ?? img(p.profile_path, "w185") ?? null,
    line: [
      Number.isFinite(years) ? `${years} ${plural(years, "godina", "godine", "godina")}` : null,
      `${chinese.length} ${plural(chinese.length, "kineska drama", "kineske drame", "kineskih drama")}`,
      first ? `od ${first}.` : null,
    ].filter(Boolean).join(" · "),
    bio: p.biography ?? "",
    born: [p.birthday ? new Date(p.birthday).toLocaleDateString("hr-HR", { day: "numeric", month: "long", year: "numeric" }) : null, p.place_of_birth].filter(Boolean).join(" · "),
    photos: (p.images?.profiles ?? []).slice(1, 9).flatMap((x) => img(x.file_path, "w342") ?? []),
    // prekidač Kineske/Sve samo kad ima razlike
    filter: chinese.length !== credits.length,
    all,
    credits: (all ? credits : chinese).map((c) => ({
      id: c.id, title: c.name, poster: img(c.poster_path, "w342") ?? null,
      sub: [c.first_air_date?.slice(0, 4) || "Uskoro", c.character].filter(Boolean).join(" · "),
    })),
    accent,
  };
}

export function PersonClient() {
  const router = useRouter();
  const sp = useSearchParams();
  const id = sp.get("id") ?? "";
  const all = sp.get("sve") === "1";
  const [{ accent }] = useSettings();
  const { data: p, loading, error } = useAsync(() => (hasTmdb() && /^\d+$/.test(id) ? getPerson(id) : Promise.resolve(null)), [id]);
  const state = useMemo(() => (p && !loading ? buildState(p, all, accent) : null), [p, loading, all, accent]);

  useNativeScreen("LotusPerson", state, ({ name, value }: ScreenAction) => {
    switch (name) {
      case "back": goBack(router); break;
      case "drama": if (value) router.push(dramaHref(value)); break;
      case "all": router.replace(`${personHref(id)}${value === "1" ? "&sve=1" : ""}`, { scroll: false }); break;
    }
  });

  if (!hasTmdb()) return <NoTmdb />;
  if (loading) return <PageSkeleton />;
  if (!p) return <p className="px-4 pt-32 text-center text-muted">Glumac nije pronađen{error ? ` (${error.message})` : ""}.</p>;
  return <div className="min-h-svh" />;
}
