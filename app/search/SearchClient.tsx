"use client";

import { useNativeSearch } from "@/lib/nativeSearch";

/** Pretragu crta nativni (SwiftUI) ekran */
export function SearchClient() {
  useNativeSearch();
  return <div className="min-h-svh" />;
}
