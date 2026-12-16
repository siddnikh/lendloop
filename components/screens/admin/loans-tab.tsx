"use client";

import { usePaginatedQuery } from "convex/react";
import Link from "next/link";
import { Component, type ReactNode } from "react";
import { ActionButton } from "@/components/app/action-button";
import { LastActivity, LoanDates, LoanStatusBadge } from "@/components/app/loan-bits";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { EmptyState, ErrorState } from "@/components/app/states";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { AdminFooterNote, failIfForbidden, RowsSkeleton } from "@/components/screens/admin/common";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminLoanView, type LoanStatus, type PublicPerson } from "@/lib/convex-api";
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
      <NeighbourAvatar name={person.firstName} size="xs" />
      <span className="truncate">{person.firstName}</span>
      {person.trustedLender ? <TrustedBadge compact /> : null}
    </span>
  );
}

function LoanTable({ loans }: { loans: AdminLoanView[] }) {
  return (
    <div className="hidden rounded-2xl bg-card shadow-sm md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tool</TableHead>
            <TableHead>Lender</TableHead>
            <TableHead>Borrower</TableHead>
            <TableHead>Dates</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Last automation</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loans.map((loan) => (
            <TableRow key={loan.id}>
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
                {loan.lastActivity ? (
                  <LastActivity item={loan.lastActivity} />
                ) : (
                  <span className="text-xs text-muted-foreground">None</span>
                )}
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
    <ul className="space-y-3 md:hidden">
      {loans.map((loan) => (
        <li key={loan.id} className="space-y-2 rounded-2xl bg-card p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <Link href={`/loans/${loan.id}`} className="min-w-0 truncate text-base font-semibold hover:underline">
              {loan.tool.name}
            </Link>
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
          <p>
            {loan.lastActivity ? (
              <LastActivity item={loan.lastActivity} />
            ) : (
              <span className="text-xs text-muted-foreground">No automation yet</span>
            )}
          </p>
        </li>
      ))}
    </ul>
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
