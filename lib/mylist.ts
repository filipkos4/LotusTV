"use client";

import { readCached } from "./storeCache";

export interface ListItem { id: number; title: string; poster?: string; year?: string; rating?: number; addedAt: number }
const KEY = "lotus:mylist";

export function readList(): ListItem[] {
  return readCached<ListItem[]>(KEY, () => []);
}
export function inList(id: number) { return readList().some((x) => x.id === id); }
export function toggleList(item: Omit<ListItem, "addedAt">): boolean {
  const list = readList();
  const has = list.some((x) => x.id === item.id);
  const next = has ? list.filter((x) => x.id !== item.id) : [{ ...item, addedAt: Date.now() }, ...list];
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(KEY));
  return !has;
}
