import type { Metadata } from "next";
import { Suspense } from "react";
import { LoanDetailSkeleton, LoanDetailView } from "@/components/screens/loan-detail-view";

export const metadata: Metadata = { title: "Loan" };

export default function LoanPage() {
  return (
    <Suspense fallback={<LoanDetailSkeleton />}>
      <LoanDetailView />
    </Suspense>
  );
}
