import { AddonManager } from "./AddonManager";

export const metadata = { title: "Addoni" };

export default function AddonsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-24 md:px-8">
      <h1 className="text-3xl font-bold">Addoni</h1>
      <p className="mt-2 text-muted">
        Zalijepi URL do <code className="text-fg">manifest.json</code> bilo kojeg Stremio addona (AIOStreams, OpenSubtitles, katalozi…).
        Redoslijed određuje kojim se redom prikazuju izvori.
      </p>
      <AddonManager />
    </div>
  );
}
