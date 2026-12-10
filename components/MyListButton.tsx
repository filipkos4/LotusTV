"use client";

import { useEffect, useState } from "react";
import { inList, toggleList, type ListItem } from "@/lib/mylist";

export function MyListButton({ item }: { item: Omit<ListItem, "addedAt"> }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(inList(item.id)), [item.id]);
  return (
    <button
      onClick={() => setOn(toggleList(item))}
      className={`flex items-center gap-2 rounded-full border px-6 py-3 font-semibold backdrop-blur transition ${
        on ? "border-accent bg-accent/20 text-fg" : "border-white/20 bg-white/10 hover:bg-white/20"
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
        <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
      </svg>
      {on ? "Na mojoj listi" : "Moja lista"}
    </button>
  );
}
