import { Suspense } from "react";
import { SearchClient } from "./SearchClient";

export const metadata = { title: "Pretraga" };

export default function SearchPage() {
  return (
    <div className="pt-[calc(env(safe-area-inset-top)+3.5rem)] md:pt-[calc(env(safe-area-inset-top)+3rem)]">
      <Suspense>
        <SearchClient />
      </Suspense>
    </div>
  );
}
