import type { Metadata } from "next";
import { Suspense } from "react";
import { ToolDetailSkeleton, ToolDetailView } from "@/components/screens/tool-detail-view";

export const metadata: Metadata = { title: "Tool" };

export default function ToolPage() {
  return (
    <Suspense fallback={<ToolDetailSkeleton />}>
      <ToolDetailView />
    </Suspense>
  );
}
