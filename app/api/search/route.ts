import { NextResponse } from "next/server";
import { search } from "@/lib/addons/catalog";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return NextResponse.json([]);
  return NextResponse.json(await search(q));
}
