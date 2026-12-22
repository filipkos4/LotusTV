"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { setNativeSettingsInset, showNativeSettings } from "@/lib/nativeSettings";
import { screenInset } from "@/lib/nativeScreen";
import { restartApp } from "@/lib/backup";

/** Postavke crta nativni (SwiftUI) ekran */
export function SettingsClient() {
  const params = useSearchParams();
  const router = useRouter();
  const page = params.get("c");
  useEffect(() => {
    const hide = showNativeSettings(page, { go: (h) => router.push(h), reload: restartApp }, screenInset());
    const f = () => setNativeSettingsInset(screenInset());
    window.addEventListener("resize", f);
    return () => { window.removeEventListener("resize", f); hide(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  return <div className="min-h-svh" />;
}
