import { callResource, fanOut, supports } from "./client";
import { getEnabledAddons, homeChoices, isOnHome } from "./store";
import type { Meta, MetaPreview } from "./types";

/** Pretraga kroz sve addone koji imaju katalog sa "search" opcijom */
export async function search(query: string): Promise<{ addon: string; title: string; items: MetaPreview[] }[]> {
  const addons = getEnabledAddons();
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

type HomeCatalog = { title: string; items: MetaPreview[] };

/**
 * Katalozi za početnu stranicu (addoni s uključenom opcijom "showCatalogs", samo odabrani katalozi).
 * onPartial: redovi koji su već stigli, redom kao u addonu (početna ih prikazuje odmah)
 */
export async function homeCatalogs(onPartial?: (rows: HomeCatalog[]) => void): Promise<HomeCatalog[]> {
  const addons = getEnabledAddons().filter((a) => a.showCatalogs);
  const jobs = addons.flatMap((a) => homeChoices(a.manifest).filter((c) => isOnHome(a, c)).map((c) => ({ a, c })));
  const done: (HomeCatalog | null)[] = jobs.map(() => null);
  const rows = () => done.filter((r): r is HomeCatalog => !!r && r.items.length > 0);
  await Promise.all(
    jobs.map(({ a, c }, i) =>
      callResource<{ metas?: MetaPreview[] }>(a, "catalog", c.type, c.id)
        .then((r) => r.metas ?? [], () => [] as MetaPreview[])
        .then((items) => {
          done[i] = { title: c.name ?? `${a.manifest.name} · ${c.type}`, items: items.slice(0, 30) };
          if (items.length) onPartial?.(rows());
        }),
    ),
  );
  return rows();
}

/** Detalji naslova: prvi addon koji ima "meta" za taj ID */
export async function getMeta(type: string, id: string): Promise<Meta | null> {
  const addons = getEnabledAddons().filter((a) => supports(a, "meta", type, id));
  const results = await fanOut(addons, (a) => callResource<{ meta?: Meta }>(a, "meta", type, id));
  return results.find((r) => r.value?.meta)?.value?.meta ?? null;
}
