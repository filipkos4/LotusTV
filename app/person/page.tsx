import { Suspense } from "react";
import { PageSkeleton } from "@/components/Skeleton";
import { PersonClient } from "./PersonClient";

export default function PersonPage() {
  return <Suspense fallback={<PageSkeleton />}><PersonClient /></Suspense>;
}
