import type { Metadata } from "next";
import { Suspense } from "react";
import { BROWSE_GRID, BrowseToolCardSkeleton } from "@/components/tools/browse-tool-card";
import { BrowseView } from "@/components/screens/browse-view";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Browse tools" };

function BrowseSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading tools">
      <div className="space-y-2">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-44" />
      </div>
      <Skeleton className="h-11 w-full md:max-w-md" />
      <div className="flex gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-24 rounded-full" />
        ))}
      </div>
      <div className={BROWSE_GRID}>
        {Array.from({ length: 6 }, (_, i) => (
          <BrowseToolCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<BrowseSkeleton />}>
      <BrowseView />
    </Suspense>
  );
}
