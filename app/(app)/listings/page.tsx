import type { Metadata } from "next";
import { Suspense } from "react";
import { ListingsSkeleton, ListingsView } from "@/components/screens/listings-view";

export const metadata: Metadata = { title: "My Listings" };

export default function ListingsPage() {
  return (
    <Suspense fallback={<ListingsSkeleton />}>
      <ListingsView />
    </Suspense>
  );
}
