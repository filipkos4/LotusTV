import { Suspense } from "react";
import { PageSkeleton } from "@/components/Skeleton";
import { StatsClient } from "./StatsClient";

export const metadata = { title: "Statistika" };

export default function StatsPage() {
  return <Suspense fallback={<PageSkeleton />}><StatsClient /></Suspense>;
}
