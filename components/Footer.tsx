import { siteConfig } from "@/lib/config";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-border px-4 py-10 text-sm text-muted md:px-8">
      <div className="mx-auto max-w-7xl space-y-2">
        <p className="font-semibold text-fg">{siteConfig.name}</p>
        <p>Osobni media centar. Sadržaj dolazi iz addona koje sam instaliraš.</p>
      </div>
    </footer>
  );
}
