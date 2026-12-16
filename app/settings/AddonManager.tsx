"use client";

import { useEffect, useState } from "react";
import { fetchManifest, normalizeManifestUrl } from "@/lib/addons/client";
import { addonHost, addonKey, catalogKey, catalogLabel, DEFAULT_ADDONS, getAddons, homeChoices, isOnHome, newAddon, saveAddons, setHomeCatalog } from "@/lib/addons/store";
import type { InstalledAddon } from "@/lib/addons/types";

const RES_LABEL: Record<string, string> = { stream: "Izvori", subtitles: "Titlovi", catalog: "Katalozi", meta: "Podaci" };
const resNames = (a: InstalledAddon) =>
  a.manifest.resources.map((r) => (typeof r === "string" ? r : r.name)).filter((r) => r in RES_LABEL);

export function AddonManager() {
  const [addons, setAddons] = useState<InstalledAddon[] | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => setAddons(getAddons()), []);

  const update = (next: InstalledAddon[]) => { saveAddons(next); setAddons(next); };

  async function install(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim() || !addons) return;
    setBusy(true);
    setMsg(null);
    try {
      const manifestUrl = normalizeManifestUrl(url);
      const manifest = await fetchManifest(manifestUrl);
      if (manifest.behaviorHints?.configurationRequired)
        throw new Error("ovaj addon prvo treba konfigurirati na njegovoj stranici, a zatim zalijepiti URL koji dobiješ");
      const i = addons.findIndex((a) => a.manifestUrl === manifestUrl);
      const entry = newAddon(manifestUrl, manifest);
      update(i >= 0 ? addons.map((a, j) => (j === i ? { ...a, manifest } : a)) : [...addons, entry]);
      setMsg({ ok: true, text: `Instaliran: ${manifest.name}` });
      setUrl("");
    } catch (err) {
      setMsg({ ok: false, text: `Ne mogu učitati addon: ${(err as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  function patch(i: number, p: Partial<InstalledAddon>) {
    update(addons!.map((a, j) => (j === i ? { ...a, ...p } : a)));
  }
  function move(i: number, d: -1 | 1) {
    const next = [...addons!];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    update(next);
  }
  async function refresh(i: number) {
    try {
      patch(i, { manifest: await fetchManifest(addons![i].manifestUrl) });
      setMsg({ ok: true, text: "Manifest osvježen" });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    }
  }
  function remove(i: number) {
    if (confirm(`Ukloniti addon „${addons![i].manifest.name}”?`)) update(addons!.filter((_, j) => j !== i));
  }

  return (
    <div className="mt-3 space-y-5">
      <form onSubmit={install} className="flex flex-col gap-2 sm:flex-row">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://…/manifest.json"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          className="flex-1 rounded-xl border border-white/10 bg-surface px-4 py-3 outline-none focus:border-accent/70"
        />
        <button disabled={busy} className="rounded-full bg-accent px-6 py-3 font-bold disabled:opacity-50">
          {busy ? "Učitavam…" : "Instaliraj"}
        </button>
      </form>
      {msg && <p className={msg.ok ? "text-green-400" : "text-accent-soft"}>{msg.text}</p>}

      <ul className="space-y-3">
        {addons?.map((a, i) => (
          <li key={addonKey(a)} className={`rounded-2xl border border-white/5 bg-surface p-4 ${a.enabled ? "" : "opacity-50"}`}>
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-2 text-lg font-bold">
                {a.manifest.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.manifest.logo} alt="" className="h-full w-full object-contain" />
                ) : (
                  a.manifest.name[0]
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {a.manifest.name} <span className="text-xs font-normal text-muted">v{a.manifest.version}</span>
                </p>
                <p className="truncate text-xs text-muted">{addonHost(a)}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {resNames(a).map((r) => (
                    <span key={r} className="rounded-md bg-surface-2 px-2 py-0.5 text-xs">{RES_LABEL[r]}</span>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/5 pt-3 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={a.enabled} onChange={(e) => patch(i, { enabled: e.target.checked })} />
                Uključen
              </label>
              {homeChoices(a.manifest).length > 0 && (
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={a.showCatalogs} onChange={(e) => patch(i, { showCatalogs: e.target.checked })} />
                  Katalozi na početnoj
                </label>
              )}
              {a.showCatalogs && homeChoices(a.manifest).length > 1 && (
                <details className="w-full">
                  <summary className="cursor-pointer text-fg/70">
                    Odaberi kataloge ({homeChoices(a.manifest).filter((c) => isOnHome(a, c)).length} od {homeChoices(a.manifest).length})
                  </summary>
                  <div className="mt-2 flex gap-3 text-xs">
                    <button onClick={() => patch(i, setHomeCatalog(a, "all", true))} className="underline">Sve</button>
                    <button onClick={() => patch(i, setHomeCatalog(a, "all", false))} className="underline">Nijedan</button>
                  </div>
                  <div className="mt-2 grid max-h-72 gap-1 overflow-y-auto sm:grid-cols-2">
                    {homeChoices(a.manifest).map((c) => (
                      <label key={catalogKey(c)} className="flex items-center gap-2">
                        <input type="checkbox" checked={isOnHome(a, c)} onChange={(e) => patch(i, setHomeCatalog(a, catalogKey(c), e.target.checked))} />
                        {catalogLabel(c)}
                      </label>
                    ))}
                  </div>
                </details>
              )}
              <div className="ml-auto flex gap-1">
                <button disabled={i === 0} onClick={() => move(i, -1)} className="rounded px-2 py-1 hover:bg-surface-2 disabled:opacity-30" aria-label="Gore">↑</button>
                <button disabled={i === addons.length - 1} onClick={() => move(i, 1)} className="rounded px-2 py-1 hover:bg-surface-2 disabled:opacity-30" aria-label="Dolje">↓</button>
                <button onClick={() => refresh(i)} className="rounded px-2 py-1 hover:bg-surface-2" aria-label="Osvježi">⟳</button>
                <button onClick={() => remove(i)} className="rounded px-2 py-1 text-accent-soft hover:bg-surface-2">Ukloni</button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface p-4 text-sm text-muted">
        <span>Addoni i ključevi spremaju se samo na ovom uređaju.</span>
        <button onClick={() => confirm("Vratiti zadane addone?") && update(DEFAULT_ADDONS)} className="text-accent-soft hover:underline">
          Vrati zadane
        </button>
      </div>
    </div>
  );
}
