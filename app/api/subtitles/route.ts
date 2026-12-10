import { NextResponse } from "next/server";
import { callResource, fanOut, supports } from "@/lib/addons/client";
import { addonKey, getEnabledAddons } from "@/lib/addons/store";
import type { AddonResult, Subtitle } from "@/lib/addons/types";

/** /api/subtitles?type=series&id=tt..:1:1[&filename=...&videoSize=...] */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const type = sp.get("type") ?? "series";
  const id = sp.get("id");
  if (!id) return NextResponse.json({ error: "Nedostaje id" }, { status: 400 });
  const extra: Record<string, string> = {};
  for (const k of ["filename", "videoSize", "videoHash"]) {
    const v = sp.get(k);
    if (v) extra[k] = v;
  }

  const addons = (await getEnabledAddons()).filter((a) => supports(a, "subtitles", type, id));
  const results = await fanOut(addons, (a) =>
    callResource<{ subtitles?: Subtitle[] }>(a, "subtitles", type, id, Object.keys(extra).length ? extra : undefined),
  );
  const out: AddonResult<Subtitle>[] = results.map((r) => ({
    addon: r.addon.manifest.name,
    addonId: addonKey(r.addon),
    items: r.value?.subtitles ?? [],
    error: r.error,
  }));
  return NextResponse.json(out);
}
