import type { Metadata } from "next";
import { Suspense } from "react";
import { NewToolView, ToolFormSkeleton } from "@/components/screens/tool-form";

export const metadata: Metadata = { title: "List a tool" };

export default function NewToolPage() {
  return (
    <Suspense fallback={<ToolFormSkeleton />}>
      <NewToolView />
    </Suspense>
  );
}
