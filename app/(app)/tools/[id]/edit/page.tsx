import type { Metadata } from "next";
import { Suspense } from "react";
import { EditToolView, ToolFormSkeleton } from "@/components/screens/tool-form";

export const metadata: Metadata = { title: "Edit Tool" };

export default function EditToolPage() {
  return (
    <Suspense fallback={<ToolFormSkeleton />}>
      <EditToolView />
    </Suspense>
  );
}
