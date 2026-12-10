import { AddonManager } from "./AddonManager";
import { TmdbKeyForm } from "./TmdbKeyForm";

export const metadata = { title: "Postavke" };

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-[calc(env(safe-area-inset-top)+5rem)] md:px-8 md:pt-28">
      <h1 className="text-3xl font-black tracking-tight md:text-5xl">Postavke</h1>

      <h2 className="mt-10 text-xl font-bold">TMDB</h2>
      <p className="mt-1 text-sm text-muted">Posteri, opisi, glumci s fotografijama i slike epizoda.</p>
      <TmdbKeyForm />

      <h2 className="mt-12 text-xl font-bold">Addoni</h2>
      <p className="mt-1 text-sm text-muted">
        Zalijepi URL do <code className="text-fg">manifest.json</code> bilo kojeg Stremio addona (AIOStreams, OpenSubtitles, katalozi…).
        Redoslijed određuje kojim se redom prikazuju izvori.
      </p>
      <AddonManager />
    </div>
  );
}
