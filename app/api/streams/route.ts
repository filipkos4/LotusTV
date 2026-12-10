import { NextResponse } from "next/server";
import { callResource, fanOut, supports } from "@/lib/addons/client";
import { addonKey, getEnabledAddons } from "@/lib/addons/store";
import type { AddonResult, Stream } from "@/lib/addons/types";

/** /api/streams?type=series&id=tt1234567:1:1 → streamovi iz svih addona */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const type = sp.get("type") ?? "series";
  const id = sp.get("id");
  if (!id) return NextResponse.json({ error: "Nedostaje id" }, { status: 400 });

  const addons = (await getEnabledAddons()).filter((a) => supports(a, "stream", type, id));
  const results = await fanOut(addons, (a) => callResource<{ streams?: Stream[] }>(a, "stream", type, id));
  const out: AddonResult<Stream>[] = results.map((r) => ({
    addon: r.addon.manifest.name,
    addonId: addonKey(r.addon),
    items: r.value?.streams ?? [],
    error: r.error,
  }));
  return NextResponse.json(out);
}
