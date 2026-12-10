"use client";

import { useEffect, useState } from "react";
import { PosterGrid } from "@/components/cards";
import { readList, type ListItem } from "@/lib/mylist";

export function MyListClient() {
  const [items, setItems] = useState<ListItem[] | null>(null);
  useEffect(() => setItems(readList()), []);
  if (items === null) return null;
  if (!items.length) return <p className="text-muted">Lista je prazna. Na stranici drame klikni „Moja lista”.</p>;
  return (
    <PosterGrid
      items={items.map((i) => ({ href: `/drama/${i.id}`, title: i.title, poster: i.poster, year: i.year, rating: i.rating }))}
    />
  );
}
