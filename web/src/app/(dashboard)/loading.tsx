"use client";

import { Skeleton, SkeletonCard, SkeletonStats } from "@/components/ui/Skeleton";

export default function DashboardLoading() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
      {/* Title skeleton */}
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <SkeletonStats count={4} />
      <SkeletonCard />
      <SkeletonCard />
    </div>
  );
}
