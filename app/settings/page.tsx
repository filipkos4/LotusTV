import { Suspense } from "react";
import { SettingsClient } from "./SettingsClient";

export const metadata = { title: "Postavke" };

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsClient />
    </Suspense>
  );
}
