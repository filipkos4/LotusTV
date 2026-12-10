import { Suspense } from "react";
import { SearchClient } from "./SearchClient";

export const metadata = { title: "Pretraga" };

export default function SearchPage() {
  return (
    <div className="pt-24">
      <Suspense>
        <SearchClient />
      </Suspense>
    </div>
  );
}
