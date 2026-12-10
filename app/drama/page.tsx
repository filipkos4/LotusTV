import { Suspense } from "react";
import { PageSkeleton } from "@/components/Skeleton";
import { DramaClient } from "./DramaClient";

export default function DramaPage() {
  return <Suspense fallback={<PageSkeleton />}><DramaClient /></Suspense>;
}
