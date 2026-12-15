import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminSkeleton, AdminView } from "@/components/screens/admin/admin-view";

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminView />
    </Suspense>
  );
}
