"use client";

import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Retryable } from "@/components/app/retryable";
import { useMe } from "@/components/app/session";
import { UrlTabs, useUrlTab } from "@/components/app/url-tabs";
import { RowsSkeleton } from "@/components/screens/admin/common";
import { IntegrationTab } from "@/components/screens/admin/integration-tab";
import { LendersTab } from "@/components/screens/admin/lenders-tab";
import { ListingsTab } from "@/components/screens/admin/listings-tab";
import { LoansTab } from "@/components/screens/admin/loans-tab";
import { TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";

const TABS = ["loans", "listings", "lenders", "integration"] as const;

export function AdminSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="space-y-2">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-4 w-40" />
      </div>
      <Skeleton className="h-10 w-80 max-w-full" />
      <RowsSkeleton />
    </div>
  );
}

export function AdminView() {
  const me = useMe();
  const [tab, setTab] = useUrlTab("tab", TABS, "loans");

  if (!me) return <AdminSkeleton />;
  if (me.role !== "admin") notFound();

  return (
    <div className="space-y-6">
      <PageHeader title="Admin" description="Signed in as admin" />
      <UrlTabs
        label="Admin sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "loans", label: "Loans" },
          { value: "listings", label: "Listings" },
          { value: "lenders", label: "Lenders" },
          { value: "integration", label: "Integration" },
        ]}
      >
        <TabsContent value="loans" className="mt-4">
          <Retryable>
            <LoansTab />
          </Retryable>
        </TabsContent>
        <TabsContent value="listings" className="mt-4">
          <Retryable>
            <ListingsTab />
          </Retryable>
        </TabsContent>
        <TabsContent value="lenders" className="mt-4">
          <Retryable>
            <LendersTab />
          </Retryable>
        </TabsContent>
        <TabsContent value="integration" className="mt-4">
          <Retryable>
            <IntegrationTab />
          </Retryable>
        </TabsContent>
      </UrlTabs>
    </div>
  );
}
