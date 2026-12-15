import type { Metadata } from "next";
import { Suspense } from "react";
import { RequestsSkeleton, RequestsView } from "@/components/screens/requests-view";

export const metadata: Metadata = { title: "My Requests" };

export default function RequestsPage() {
  return (
    <Suspense fallback={<RequestsSkeleton />}>
      <RequestsView />
    </Suspense>
  );
}
