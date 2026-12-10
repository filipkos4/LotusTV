import { NextResponse } from "next/server";
import { fetchManifest, normalizeManifestUrl } from "@/lib/addons/client";
import { addonKey, getAddons, saveAddons } from "@/lib/addons/store";
import { toPublic } from "@/lib/addons/public";

export async function GET() {
  return NextResponse.json((await getAddons()).map(toPublic));
}

/** Instaliraj addon: { url } */
export async function POST(req: Request) {
  try {
    const { url } = (await req.json()) as { url: string };
    const manifestUrl = normalizeManifestUrl(url);
    const manifest = await fetchManifest(manifestUrl);
    // Nekonfigurirani addoni (npr. AIOStreams bez postavki) to javljaju u manifestu
    if (manifest.behaviorHints?.configurationRequired)
      return NextResponse.json({ error: "Ovaj addon prvo treba konfigurirati na njegovoj stranici. Zalijepi URL koji dobiješ nakon konfiguracije." }, { status: 400 });
    const addons = await getAddons();
    const existing = addons.findIndex((a) => a.manifestUrl === manifestUrl);
    const entry = { manifestUrl, manifest, enabled: true, showCatalogs: (manifest.catalogs?.length ?? 0) > 0 };
    if (existing >= 0) addons[existing] = { ...addons[existing], manifest };
    else addons.push(entry);
    await saveAddons(addons);
    return NextResponse.json(toPublic(entry));
  } catch (e) {
    return NextResponse.json({ error: `Ne mogu učitati addon: ${(e as Error).message}` }, { status: 400 });
  }
}

/** Promjena: { key, enabled?, showCatalogs?, move?: "up" | "down", refresh?: true } */
export async function PATCH(req: Request) {
  const body = (await req.json()) as { key: string; enabled?: boolean; showCatalogs?: boolean; move?: "up" | "down"; refresh?: boolean };
  const addons = await getAddons();
  const i = addons.findIndex((a) => addonKey(a) === body.key);
  if (i < 0) return NextResponse.json({ error: "Addon ne postoji" }, { status: 404 });
  if (body.enabled !== undefined) addons[i].enabled = body.enabled;
  if (body.showCatalogs !== undefined) addons[i].showCatalogs = body.showCatalogs;
  if (body.refresh) {
    try {
      addons[i].manifest = await fetchManifest(addons[i].manifestUrl);
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 400 });
    }
  }
  if (body.move) {
    const j = body.move === "up" ? i - 1 : i + 1;
    if (j >= 0 && j < addons.length) [addons[i], addons[j]] = [addons[j], addons[i]];
  }
  await saveAddons(addons);
  return NextResponse.json((await getAddons()).map(toPublic));
}

export async function DELETE(req: Request) {
  const key = new URL(req.url).searchParams.get("key");
  const addons = (await getAddons()).filter((a) => addonKey(a) !== key);
  await saveAddons(addons);
  return NextResponse.json(addons.map(toPublic));
}
