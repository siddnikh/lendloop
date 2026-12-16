import type { Metadata } from "next";
import { Suspense } from "react";
import { BROWSE_GRID_LARGE, BrowseToolCardSkeleton } from "@/components/tools/browse-tool-card";
import { BrowseView } from "@/components/screens/browse-view";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Browse tools" };

function BrowseSkeleton() {
  return (
    <div
      data-wide-page=""
      aria-busy="true"
      aria-label="Loading tools"
      className="lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:items-start lg:gap-8 xl:grid-cols-[18.75rem_minmax(0,1fr)]"
    >
      <div className="hidden space-y-4 lg:block">
        <Skeleton className="h-12 w-full rounded-full" />
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-24 rounded-full" />
          ))}
        </div>
        <Skeleton className="h-48 rounded-2xl" />
      </div>
      <div className="min-w-0 space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-4 w-44" />
        </div>
        <div className="space-y-3 lg:hidden">
          <Skeleton className="h-12 w-full rounded-full" />
          <div className="flex gap-2">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-24 rounded-full" />
            ))}
          </div>
        </div>
        <div className={BROWSE_GRID_LARGE}>
          {Array.from({ length: 6 }, (_, i) => (
            <BrowseToolCardSkeleton key={i} />
          ))}
        </div>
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
