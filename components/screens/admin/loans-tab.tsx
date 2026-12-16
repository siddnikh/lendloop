"use client";

import { usePaginatedQuery } from "convex/react";
import { BellRing, CircleDashed, Send, TriangleAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Component, type ReactNode } from "react";
import { ActionButton } from "@/components/app/action-button";
import { LoanDates, LoanStatusBadge } from "@/components/app/loan-bits";
import { MemberSince } from "@/components/app/member-since";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { EmptyState, ErrorState } from "@/components/app/states";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { AdminFooterNote, failIfForbidden, RowsSkeleton } from "@/components/screens/admin/common";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, type ActivityItem, type AdminLoanView, type LoanStatus, type PublicPerson } from "@/lib/convex-api";
import { formatTimestamp } from "@/lib/format";
import { useUrlParams } from "@/lib/use-url-param";
import { cn } from "@/lib/utils";

type Filter = LoanStatus | "all" | "overdue";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "requested", label: "Requested" },
  { value: "approved", label: "Approved" },
  { value: "overdue", label: "Overdue" },
  { value: "returned", label: "Returned" },
  { value: "declined", label: "Declined" },
  { value: "cancelled", label: "Cancelled" },
];

function parseFilter(raw: string | null): Filter {
  return FILTERS.find((f) => f.value === raw)?.value ?? "all";
}

class LoansBoundary extends Component<{ children: ReactNode }, { error: unknown; attempt: number }> {
  state = { error: null as unknown, attempt: 0 };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  render() {
    if (this.state.error) {
      failIfForbidden(this.state.error);
      return (
        <ErrorState
          title="Couldn’t load loans"
          onRetry={() => this.setState((s) => ({ error: null, attempt: s.attempt + 1 }))}
        />
      );
    }
    return <div key={this.state.attempt}>{this.props.children}</div>;
  }
}

function Person({ person }: { person: PublicPerson }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <NeighbourAvatar name={person.firstName} imageUrl={person.imageUrl} size="sm" className="size-6" />
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{person.firstName}</span>
          {person.trustedLender ? <TrustedBadge compact /> : null}
        </span>
        <MemberSince ms={person.memberSince} compact className="leading-4" />
      </span>
    </span>
  );
}

// Mirrors EVENTS_RETENTION_DAYS in convex/maintenance.ts.
const AUTOMATION_KEPT_DAYS = 180;

function automationMeta(item: ActivityItem): { label: string; icon: LucideIcon; failed: boolean } {
  if (item.kind === "delivery_failure") return { label: "Delivery failed", icon: TriangleAlert, failed: true };
  if (item.kind === "reminder") {
    return item.status === "failed"
      ? { label: "Reminder failed", icon: TriangleAlert, failed: true }
      : { label: "Reminder sent", icon: BellRing, failed: false };
  }
  return item.status === "failed"
    ? { label: "Discord alert failed", icon: TriangleAlert, failed: true }
    : { label: "Discord alert sent", icon: Send, failed: false };
}

const MINUTE_MS = 60_000;
const shortDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

// Short on purpose so the chip fits the table column; the tooltip carries the exact time.
function shortAgo(ms: number, now = Date.now()): string {
  const diff = Math.max(0, now - ms);
  if (diff < MINUTE_MS) return "just now";
  if (diff < 60 * MINUTE_MS) return `${Math.floor(diff / MINUTE_MS)}m ago`;
  if (diff < 24 * 60 * MINUTE_MS) return `${Math.floor(diff / (60 * MINUTE_MS))}h ago`;
  if (diff < 7 * 24 * 60 * MINUTE_MS) return `${Math.floor(diff / (24 * 60 * MINUTE_MS))}d ago`;
  return shortDate.format(ms);
}

function AutomationChip({ item }: { item: ActivityItem | null }) {
  if (!item) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={<span tabIndex={0} />}
          className="inline-flex h-6 items-center gap-1.5 rounded-full border border-dashed border-border px-2 text-xs whitespace-nowrap text-muted-foreground"
        >
          <CircleDashed aria-hidden="true" className="size-3.5" />
          No alerts yet
        </TooltipTrigger>
        <TooltipContent className="max-w-64 text-pretty">
          No Discord alert or reminder is on record for this loan. Demo loans, or loans made before alerts were
          switched on, may have none, and records older than {AUTOMATION_KEPT_DAYS} days are cleared.
        </TooltipContent>
      </Tooltip>
    );
  }
  const { label, icon: Icon, failed } = automationMeta(item);
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span tabIndex={0} />}
        className={cn(
          "inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-xs font-medium whitespace-nowrap",
          failed ? "bg-status-overdue text-warning" : "bg-muted text-foreground",
        )}
      >
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
        {label}
        <span aria-hidden="true" className="opacity-60">
          ·
        </span>
        <time dateTime={new Date(item.occurredAt).toISOString()} className={cn("tabular-nums", !failed && "text-muted-foreground")}>
          {shortAgo(item.occurredAt)}
        </time>
      </TooltipTrigger>
      <TooltipContent>
        {label}, {formatTimestamp(item.occurredAt)}
      </TooltipContent>
    </Tooltip>
  );
}

function RowNumber({ n }: { n: number }) {
  return <span className="font-mono text-xs text-muted-foreground tabular-nums">{n}</span>;
}

function LoanTable({ loans }: { loans: AdminLoanView[] }) {
  return (
    <div className="hidden rounded-2xl bg-card shadow-sm md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 text-right">
              <span aria-hidden="true">#</span>
              <span className="sr-only">Row number</span>
            </TableHead>
            <TableHead>Tool</TableHead>
            <TableHead>Lender</TableHead>
            <TableHead>Borrower</TableHead>
            <TableHead>Dates</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Last automation</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loans.map((loan, i) => (
            <TableRow key={loan.id}>
              <TableCell className="w-10 text-right">
                <RowNumber n={i + 1} />
              </TableCell>
              <TableCell className="max-w-56">
                <Link href={`/loans/${loan.id}`} className="block truncate font-medium hover:underline">
                  {loan.tool.name}
                </Link>
              </TableCell>
              <TableCell className="max-w-40">
                <Person person={loan.owner} />
              </TableCell>
              <TableCell className="max-w-40">
                <Person person={loan.borrower} />
              </TableCell>
              <TableCell className="tabular-nums">
                <LoanDates loan={loan} />
              </TableCell>
              <TableCell>
                <LoanStatusBadge loan={loan} />
              </TableCell>
              <TableCell>
                <AutomationChip item={loan.lastActivity} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function LoanCards({ loans }: { loans: AdminLoanView[] }) {
  return (
    <ol className="space-y-3 md:hidden">
      {loans.map((loan, i) => (
        <li key={loan.id} className="space-y-2 rounded-2xl bg-card p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="shrink-0">
                <span className="sr-only">Row </span>
                <RowNumber n={i + 1} />
              </span>
              <Link href={`/loans/${loan.id}`} className="min-w-0 truncate text-base font-semibold hover:underline">
                {loan.tool.name}
              </Link>
            </span>
            <LoanStatusBadge loan={loan} />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1.5">
              Lender: <Person person={loan.owner} />
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              Borrower: <Person person={loan.borrower} />
            </span>
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            <LoanDates loan={loan} />
          </p>
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            <span className="shrink-0">Last automation:</span>
            <AutomationChip item={loan.lastActivity} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function LoansList({ filter, onClear }: { filter: Filter; onClear: () => void }) {
  const overdueOnly = filter === "overdue";
  const status: LoanStatus | undefined = filter === "all" ? undefined : overdueOnly ? "approved" : filter;
  const pageSize = overdueOnly ? 100 : 25;
  const { results, status: pageStatus, loadMore } = usePaginatedQuery(
    api.admin.listAllLoans,
    { status },
    { initialNumItems: pageSize },
  );

  if (pageStatus === "LoadingFirstPage") return <RowsSkeleton />;

  // The backend filters by stored status only, so overdue is narrowed here from the approved loans loaded so far.
  const loans = overdueOnly ? results.filter((l) => l.isOverdue) : results;
  const more = pageStatus === "CanLoadMore" || pageStatus === "LoadingMore";
  const scanned = overdueOnly ? (
    <p className="text-sm text-muted-foreground tabular-nums">
      Overdue loans among the {results.length} approved loans loaded{more ? " so far. Load more to check the rest." : "."}
    </p>
  ) : null;

  const loadMoreButton = more ? (
    <div className="flex justify-center">
      <ActionButton
        variant="outline"
        pending={pageStatus === "LoadingMore"}
        pendingLabel="Loading…"
        onClick={() => loadMore(pageSize)}
      >
        Load more
      </ActionButton>
    </div>
  ) : null;

  if (loans.length === 0) {
    return (
      <div className="space-y-4">
        {scanned}
        <EmptyState
          size="compact"
          title={overdueOnly ? (more ? "No overdue loans so far" : "Nothing is overdue") : "Nothing to review"}
          body={overdueOnly ? undefined : "No loans match this filter."}
          action={
            filter !== "all" ? (
              <ActionButton variant="outline" onClick={onClear}>
                Clear filters
              </ActionButton>
            ) : undefined
          }
        />
        {loadMoreButton}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {scanned}
      <LoanTable loans={loans} />
      <LoanCards loans={loans} />
      {pageStatus === "LoadingMore" ? (
        <div className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-sm" aria-hidden="true">
          <Skeleton className="h-5 w-2/5" />
          <Skeleton className="h-5 w-1/5" />
        </div>
      ) : null}
      {loadMoreButton ?? <p className="text-center text-sm text-muted-foreground">That’s every loan.</p>}
    </div>
  );
}

export function LoansTab() {
  const { searchParams, setParams } = useUrlParams();
  const active = parseFilter(searchParams.get("status"));

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Filter by status" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {FILTERS.map((f) => (
          <ActionButton
            key={f.value}
            variant={active === f.value ? "default" : "outline"}
            aria-pressed={active === f.value}
            className={cn("shrink-0 rounded-full", active === f.value && "font-semibold")}
            onClick={() => setParams({ status: f.value === "all" ? null : f.value })}
          >
            {f.label}
          </ActionButton>
        ))}
      </div>
      <LoansBoundary>
        <LoansList key={active} filter={active} onClear={() => setParams({ status: null })} />
      </LoansBoundary>
      <AdminFooterNote />
    </div>
  );
}
