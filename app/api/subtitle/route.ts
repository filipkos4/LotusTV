import { decodeSubtitle, toVtt } from "@/lib/subtitles";

/** Dohvati titl s addona i vrati ga kao WebVTT (rješava CORS, kodiranje i SRT format) */
export async function GET(req: Request) {
  const url = new URL(req.url).searchParams.get("url");
  if (!url || !/^https?:\/\//.test(url)) return new Response("Neispravan URL", { status: 400 });
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000), redirect: "follow" });
    if (!res.ok) return new Response(`HTTP ${res.status}`, { status: 502 });
    const text = decodeSubtitle(Buffer.from(await res.arrayBuffer()));
    return new Response(toVtt(text), {
      headers: { "Content-Type": "text/vtt; charset=utf-8", "Cache-Control": "public, max-age=86400" },
    });
  } catch (e) {
    return new Response(`Greška: ${(e as Error).message}`, { status: 502 });
  }
}
