import "server-only";
import { callResource, fanOut, supports } from "./client";
import { getEnabledAddons } from "./store";
import type { Meta, MetaPreview } from "./types";

/** Pretraga kroz sve addone koji imaju katalog sa "search" opcijom */
export async function search(query: string): Promise<{ addon: string; title: string; items: MetaPreview[] }[]> {
  const addons = await getEnabledAddons();
  const jobs: { addon: (typeof addons)[number]; type: string; id: string; title: string }[] = [];
  for (const a of addons) {
    for (const c of a.manifest.catalogs ?? []) {
      const hasSearch = c.extra?.some((e) => e.name === "search") || c.extraSupported?.includes("search");
      if (hasSearch) jobs.push({ addon: a, type: c.type, id: c.id, title: `${a.manifest.name} · ${c.name ?? c.type}` });
    }
  }
  const settled = await Promise.allSettled(
    jobs.map((j) => callResource<{ metas?: MetaPreview[] }>(j.addon, "catalog", j.type, j.id, { search: query })),
  );
  return settled
    .map((s, i) => ({
      addon: jobs[i].addon.manifest.name,
      title: jobs[i].title,
      items: s.status === "fulfilled" ? (s.value.metas ?? []) : [],
    }))
    .filter((r) => r.items.length > 0);
}

/** Katalozi za početnu stranicu (samo addoni s uključenom opcijom "showCatalogs") */
export async function homeCatalogs(): Promise<{ title: string; items: MetaPreview[] }[]> {
  const addons = (await getEnabledAddons()).filter((a) => a.showCatalogs);
  const jobs = addons.flatMap((a) =>
    (a.manifest.catalogs ?? [])
      .filter((c) => !c.extra?.some((e) => e.isRequired) && !(c.extraRequired?.length))
      .map((c) => ({ a, c })),
  );
  const settled = await Promise.allSettled(
    jobs.map(({ a, c }) => callResource<{ metas?: MetaPreview[] }>(a, "catalog", c.type, c.id)),
  );
  return settled
    .map((s, i) => ({
      title: jobs[i].c.name ?? `${jobs[i].a.manifest.name} · ${jobs[i].c.type}`,
      items: s.status === "fulfilled" ? (s.value.metas ?? []).slice(0, 30) : [],
    }))
    .filter((r) => r.items.length > 0);
}

/** Detalji naslova: prvi addon koji ima "meta" za taj ID */
export async function getMeta(type: string, id: string): Promise<Meta | null> {
  const addons = (await getEnabledAddons()).filter((a) => supports(a, "meta", type, id));
  const results = await fanOut(addons, (a) => callResource<{ meta?: Meta }>(a, "meta", type, id));
  return results.find((r) => r.value?.meta)?.value?.meta ?? null;
}
