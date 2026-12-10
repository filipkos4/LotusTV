"use client";

import { useEffect, useState } from "react";
import type { PublicAddon } from "@/lib/addons/public";

const RES_LABEL: Record<string, string> = {
  stream: "Izvori",
  subtitles: "Titlovi",
  catalog: "Katalozi",
  meta: "Podaci",
};

export function AddonManager() {
  const [addons, setAddons] = useState<PublicAddon[] | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/addons").then((r) => r.json()).then(setAddons);
  }, []);

  async function install(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/addons", { method: "POST", body: JSON.stringify({ url }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: data.error });
    setMsg({ ok: true, text: `Instaliran: ${data.name}` });
    setUrl("");
    setAddons(await (await fetch("/api/addons")).json());
  }

  async function patch(key: string, body: Record<string, unknown>) {
    const res = await fetch("/api/addons", { method: "PATCH", body: JSON.stringify({ key, ...body }) });
    const data = await res.json();
    if (!res.ok) return setMsg({ ok: false, text: data.error });
    setAddons(data);
    if (body.refresh) setMsg({ ok: true, text: "Manifest osvježen" });
  }

  async function remove(a: PublicAddon) {
    if (!confirm(`Ukloniti addon „${a.name}”?`)) return;
    setAddons(await (await fetch(`/api/addons?key=${encodeURIComponent(a.key)}`, { method: "DELETE" })).json());
  }

  return (
    <div className="mt-8 space-y-6">
      <form onSubmit={install} className="flex flex-col gap-2 sm:flex-row">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://…/manifest.json"
          className="flex-1 rounded-md border border-border bg-surface px-4 py-2.5 outline-none focus:border-accent"
        />
        <button disabled={busy} className="rounded-md bg-accent px-6 py-2.5 font-semibold disabled:opacity-50">
          {busy ? "Učitavam…" : "Instaliraj"}
        </button>
      </form>
      {msg && <p className={msg.ok ? "text-green-400" : "text-accent-soft"}>{msg.text}</p>}

      <ul className="space-y-3">
        {addons === null && <li className="text-muted">Učitavam…</li>}
        {addons?.map((a, i) => (
          <li key={a.key} className={`rounded-xl border border-border bg-surface p-4 ${a.enabled ? "" : "opacity-50"}`}>
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-2 text-lg font-bold">
                {a.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.logo} alt="" className="h-full w-full object-contain" />
                ) : (
                  a.name[0]
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {a.name} <span className="text-xs font-normal text-muted">v{a.version}</span>
                </p>
                <p className="truncate text-xs text-muted">{a.host}</p>
                {a.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{a.description}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {a.resources.map((r) => (
                    <span key={r} className="rounded bg-surface-2 px-2 py-0.5 text-xs">
                      {RES_LABEL[r] ?? r}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={a.enabled} onChange={(e) => patch(a.key, { enabled: e.target.checked })} />
                Uključen
              </label>
              {a.catalogCount > 0 && (
                <label className="ml-3 flex items-center gap-2">
                  <input type="checkbox" checked={a.showCatalogs} onChange={(e) => patch(a.key, { showCatalogs: e.target.checked })} />
                  Katalozi na početnoj
                </label>
              )}
              <div className="ml-auto flex gap-1">
                <button disabled={i === 0} onClick={() => patch(a.key, { move: "up" })} className="rounded px-2 py-1 hover:bg-surface-2 disabled:opacity-30" title="Gore">↑</button>
                <button disabled={i === addons.length - 1} onClick={() => patch(a.key, { move: "down" })} className="rounded px-2 py-1 hover:bg-surface-2 disabled:opacity-30" title="Dolje">↓</button>
                <button onClick={() => patch(a.key, { refresh: true })} className="rounded px-2 py-1 hover:bg-surface-2" title="Osvježi manifest">⟳</button>
                <button onClick={() => remove(a)} className="rounded px-2 py-1 text-accent-soft hover:bg-surface-2">Ukloni</button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">
        <p className="font-semibold text-fg">Savjeti</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>AIOStreams: na njegovoj stranici složi postavke, a zatim ovdje zalijepi <em>manifest URL</em> koji dobiješ.</li>
          <li>Cinemeta daje podatke o serijama i epizodama, pa ga nemoj isključiti.</li>
          <li>Addoni se spremaju samo lokalno, u <code>data/addons.json</code>, i ne idu na GitHub.</li>
        </ul>
      </div>
    </div>
  );
}
