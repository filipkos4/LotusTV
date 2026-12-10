import { NextResponse } from "next/server";
import { search } from "@/lib/addons/catalog";
import { hasTmdb, img, searchPeople, searchTv } from "@/lib/tmdb";
import { metaToPoster, personHref, tvToPoster } from "@/lib/mappers";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ dramas: [], people: [], addons: [] });

  const [tv, people, addons] = await Promise.all([
    hasTmdb() ? searchTv(q).catch(() => []) : [],
    hasTmdb() ? searchPeople(q).catch(() => []) : [],
    // bez TMDB-a pretražujemo kroz addone (Cinemeta…)
    hasTmdb() ? Promise.resolve([]) : search(q).catch(() => []),
  ]);
  return NextResponse.json({
    dramas: tv.map((t) => tvToPoster(t)),
    people: people.slice(0, 20).map((p) => ({ href: personHref(p.id), name: p.name, photo: img(p.profile_path, "w185") })),
    addons: addons.map((g) => ({ title: g.title, items: g.items.map(metaToPoster) })),
  });
}
