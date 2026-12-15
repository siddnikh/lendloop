import type { Metadata } from "next";
import { Suspense } from "react";
import { IncomingSkeleton, IncomingView } from "@/components/screens/incoming-view";

export const metadata: Metadata = { title: "Incoming Requests" };

export default function IncomingPage() {
  return (
    <Suspense fallback={<IncomingSkeleton />}>
      <IncomingView />
    </Suspense>
  );
}
