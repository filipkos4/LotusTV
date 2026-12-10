/** Playlista za VLC/mpv: preglednik je preuzme, a vanjski player je otvori */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const url = sp.get("url");
  const title = (sp.get("title") ?? "LotusTV").replace(/[\r\n]/g, " ");
  if (!url || !/^https?:\/\//.test(url)) return new Response("Neispravan URL", { status: 400 });
  const safe = title.replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 80) || "LotusTV";
  return new Response(`#EXTM3U\n#EXTINF:-1,${title}\n${url}\n`, {
    headers: {
      "Content-Type": "audio/x-mpegurl; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safe}.m3u"`,
    },
  });
}
