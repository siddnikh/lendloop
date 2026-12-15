"use client";

import { notFound } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { errorInfo } from "@/lib/errors";

export function AdminFooterNote() {
  return <p className="mt-6 text-xs text-muted-foreground">Admin actions are logged with your name and time.</p>;
}

export function RowsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-sm">
          <Skeleton className="size-12 shrink-0 rounded-[14px]" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-4 w-3/5" />
          </div>
          <Skeleton className="hidden h-6 w-24 rounded-full md:block" />
        </div>
      ))}
    </div>
  );
}

export function failIfForbidden(error: unknown) {
  if (errorInfo(error, "").code === "FORBIDDEN") notFound();
}
