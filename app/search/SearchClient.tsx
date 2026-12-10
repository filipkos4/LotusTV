"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { MetaRow } from "@/components/MetaCard";
import type { MetaPreview } from "@/lib/addons/types";

type Group = { addon: string; title: string; items: MetaPreview[] };

export function SearchClient() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [input, setInput] = useState(q);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setInput(q);
    if (!q) return setGroups(null);
    setLoading(true);
    fetch(`/api/search?q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then(setGroups)
      .catch(() => setGroups([]))
      .finally(() => setLoading(false));
  }, [q]);

  return (
    <div className="space-y-8">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/search?q=${encodeURIComponent(input.trim())}`);
        }}
        className="mx-auto max-w-7xl px-4 md:px-8"
      >
        <input
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Traži dramu, npr. Nirvana in Fire…"
          className="w-full rounded-lg border border-border bg-surface px-5 py-3 text-lg outline-none focus:border-accent"
        />
      </form>
      {loading && <p className="px-4 text-muted md:px-8 mx-auto max-w-7xl">Tražim…</p>}
      {!loading && groups?.length === 0 && (
        <p className="mx-auto max-w-7xl px-4 text-muted md:px-8">Nema rezultata. Provjeri jesu li addoni s katalogom (npr. Cinemeta) uključeni.</p>
      )}
      {!loading && groups?.map((g) => <MetaRow key={g.title} title={g.title} items={g.items} />)}
    </div>
  );
}
