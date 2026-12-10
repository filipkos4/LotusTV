import { Suspense } from "react";
import { PageSkeleton } from "@/components/Skeleton";
import { TitleClient } from "./TitleClient";

export default function TitlePage() {
  return <Suspense fallback={<PageSkeleton />}><TitleClient /></Suspense>;
}
