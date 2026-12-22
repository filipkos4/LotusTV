"use client";

import { useNativeLibrary } from "@/lib/nativeLibrary";

/** Biblioteku crta nativni (SwiftUI) ekran */
export function MyListClient() {
  useNativeLibrary();
  return <div className="min-h-svh" />;
}
