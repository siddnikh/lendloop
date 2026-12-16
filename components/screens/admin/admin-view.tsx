"use client";

import { notFound } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { PageHeader } from "@/components/app/page-header";
import { Retryable } from "@/components/app/retryable";
import { useMe } from "@/components/app/session";
import { ErrorState } from "@/components/app/states";
import { UrlTabs } from "@/components/app/url-tabs";
import { AttentionSection, type AttentionActions, type RecordsTarget } from "@/components/screens/admin/attention";
import {
  AdminSectionHeader,
  failIfForbidden,
  RetryAllButton,
  RetryButton,
  RowsSkeleton,
} from "@/components/screens/admin/common";
import { HealthSection } from "@/components/screens/admin/health";
import { IntegrationTab } from "@/components/screens/admin/integration-tab";
import { LendersTab } from "@/components/screens/admin/lenders-tab";
import { ListingsTab } from "@/components/screens/admin/listings-tab";
import { LoansTab } from "@/components/screens/admin/loans-tab";
import { StatsSection } from "@/components/screens/admin/stats";
import { TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { plural } from "@/lib/format";
import { useUrlParams } from "@/lib/use-url-param";

const TABS = ["loans", "listings", "lenders", "integration"] as const;
type Tab = (typeof TABS)[number];
const RECORDS_ID = "records";

const ACTIONS: AttentionActions = {
  retryAll: <RetryAllButton variant="default" />,
  retry: (row) => <RetryButton size="sm" outboxId={row.id} label="Retry" pendingLabel="Retrying…" />,
  resend: (row) => <RetryButton size="sm" outboxId={row.id} label="Resend" pendingLabel="Resending…" />,
};

function OverviewSkeleton() {
  return (
    <div className="space-y-10" aria-hidden="true">
      <div className="space-y-4 rounded-4xl bg-secondary p-4 sm:p-6">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        {[0, 1].map((i) => (
          <div key={i} className="flex items-start gap-4 rounded-2xl bg-card p-4 shadow-sm sm:p-5">
            <Skeleton className="size-12 shrink-0 rounded-[14px]" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-full max-w-md" />
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-4">
        <Skeleton className="h-7 w-48" />
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2 rounded-2xl bg-card p-4 shadow-sm">
              <Skeleton className="h-9 w-14" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminSkeleton() {
  return (
    <div className="space-y-10" aria-hidden="true">
      <div className="space-y-2">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-4 w-64" />
      </div>
      <OverviewSkeleton />
      <RowsSkeleton rows={3} />
    </div>
  );
}

function Overview({ onOpen }: { onOpen: (target: RecordsTarget) => void }) {
  const overview = useAppQuery(api.admin.overview, {});
  const health = useAppQuery(api.admin.integrationHealth, {});
  // Time-based checks (late reminder run, errors in the last day) must move on even when no
  // data changes, so the clock ticks once a minute rather than on every render.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  for (const q of [overview, health]) {
    if (q.status === "error") {
      failIfForbidden(q.error);
      return <ErrorState title="Couldn’t load what needs your attention" />;
    }
  }
  if (overview.status !== "success" || health.status !== "success") return <OverviewSkeleton />;

  return (
    <div className="space-y-10">
      <AttentionSection overview={overview.data} health={health.data} now={now} actions={ACTIONS} onOpen={onOpen} />
      <HealthSection overview={overview.data} health={health.data} now={now} />
    </div>
  );
}

function TabIntro({ title, count, purpose }: { title: string; count?: ReactNode; purpose: string }) {
  return (
    <div className="mb-4 space-y-0.5">
      <h3 className="flex flex-wrap items-baseline gap-x-2 text-base leading-6 font-semibold">
        {title}
        {count ? <span className="text-sm font-normal text-muted-foreground tabular-nums">{count}</span> : null}
      </h3>
      <p className="text-sm text-muted-foreground text-pretty">{purpose}</p>
    </div>
  );
}

function Records({ tab, onTab }: { tab: Tab; onTab: (tab: Tab) => void }) {
  const overview = useAppQuery(api.admin.overview, {});
  const listings = useAppQuery(api.tools.list, {});
  const lenders = useAppQuery(api.admin.listLenders, {});
  const health = useAppQuery(api.admin.integrationHealth, {});

  const listingCount = listings.status === "success" ? listings.data.length : undefined;
  const lenderCount = lenders.status === "success" ? lenders.data.length : undefined;
  const issueCount =
    health.status === "success" ? health.data.outbox.dead + health.data.outbox.unconfirmed : undefined;
  const loanSummary =
    overview.status === "success"
      ? `${overview.data.onLoanNow.count}${overview.data.onLoanNow.more ? "+" : ""} out now · ${overview.data.pendingRequests.count} awaiting an answer`
      : undefined;

  return (
    <section id={RECORDS_ID} aria-labelledby="records-heading" className="scroll-mt-24 space-y-4 border-t border-border pt-10">
      <AdminSectionHeader
        id="records-heading"
        title="Records"
        purpose="Look up any loan, listing, lender or notification. The fixes above link straight into these."
      />
      <UrlTabs
        label="Records"
        value={tab}
        onChange={onTab}
        tabs={[
          { value: "loans", label: "Loans" },
          { value: "listings", label: "Listings", count: listingCount },
          { value: "lenders", label: "Lenders", count: lenderCount },
          { value: "integration", label: "Notification log", count: issueCount || undefined },
        ]}
      >
        <TabsContent value="loans" className="mt-4">
          <TabIntro
            title="Loans"
            count={loanSummary}
            purpose="Every request and loan between neighbours. Filter by status to narrow it down."
          />
          <Retryable>
            <LoansTab />
          </Retryable>
        </TabsContent>
        <TabsContent value="listings" className="mt-4">
          <TabIntro
            title="Listings"
            count={listingCount !== undefined ? plural(listingCount, "active listing") : undefined}
            purpose="Every tool currently listed. Remove anything unsafe or that isn’t a tool."
          />
          <Retryable>
            <ListingsTab />
          </Retryable>
        </TabsContent>
        <TabsContent value="lenders" className="mt-4">
          <TabIntro
            title="Lenders"
            count={lenderCount !== undefined ? plural(lenderCount, "lender") : undefined}
            purpose="Neighbours with at least one tool listed. Mark reliable ones as trusted lenders."
          />
          <Retryable>
            <LendersTab />
          </Retryable>
        </TabsContent>
        <TabsContent value="integration" className="mt-4">
          <TabIntro
            title="Notification log"
            count={issueCount ? `${issueCount} to review` : undefined}
            purpose="Messages LendLoop hands to n8n for Discord, and anything that went wrong on the way."
          />
          <Retryable>
            <IntegrationTab />
          </Retryable>
        </TabsContent>
      </UrlTabs>
    </section>
  );
}

export function AdminView() {
  const me = useMe();
  const { searchParams, setParams } = useUrlParams();
  const raw = searchParams.get("tab");
  const tab: Tab = (TABS as readonly string[]).includes(raw ?? "") ? (raw as Tab) : "loans";

  const onTab = useCallback(
    (next: Tab) => setParams({ tab: next === "loans" ? null : next, status: null }),
    [setParams],
  );
  const onOpen = useCallback(
    (target: RecordsTarget) => {
      setParams({ tab: target.tab === "loans" ? null : target.tab, status: target.status ?? null });
      document.getElementById(RECORDS_ID)?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [setParams],
  );

  if (!me) return <AdminSkeleton />;
  if (me.role !== "admin") notFound();

  return (
    <div className="space-y-10">
      <PageHeader title="Admin" description="What needs you first, then how things are running, then the numbers, then every record." />
      <Retryable>
        <Overview onOpen={onOpen} />
      </Retryable>
      <Retryable>
        <StatsSection />
      </Retryable>
      <Records tab={tab} onTab={onTab} />
    </div>
  );
}
