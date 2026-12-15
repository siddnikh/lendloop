"use client";

import { usePaginatedQuery } from "convex/react";
import Link from "next/link";
import { Component, type ReactNode } from "react";
import { ActionButton } from "@/components/app/action-button";
import { LastActivity, LoanDates, LoanStatusBadge } from "@/components/app/loan-bits";
import { EmptyState, ErrorState } from "@/components/app/states";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { AdminFooterNote, failIfForbidden, RowsSkeleton } from "@/components/screens/admin/common";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminLoanView, type LoanStatus, type PublicPerson } from "@/lib/convex-api";
import { useUrlParams } from "@/lib/use-url-param";
import { cn } from "@/lib/utils";

const FILTERS: { value: LoanStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "requested", label: "Requested" },
  { value: "approved", label: "Approved" },
  { value: "returned", label: "Returned" },
  { value: "declined", label: "Declined" },
  { value: "cancelled", label: "Cancelled" },
];

function parseStatus(raw: string | null): LoanStatus | undefined {
  const match = FILTERS.find((f) => f.value === raw);
  return match && match.value !== "all" ? match.value : undefined;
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
      <span className="truncate">{person.firstName}</span>
      {person.trustedLender ? <TrustedBadge compact /> : null}
    </span>
  );
}

function LoanTable({ loans }: { loans: AdminLoanView[] }) {
  return (
    <div className="hidden rounded-xl bg-card shadow-sm md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tool</TableHead>
            <TableHead>Lender</TableHead>
            <TableHead>Borrower</TableHead>
            <TableHead>Dates</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Last Automation</TableHead>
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
        <li key={loan.id} className="space-y-2 rounded-xl bg-card p-4 shadow-sm">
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

function LoansList({ status, onClear }: { status: LoanStatus | undefined; onClear: () => void }) {
  const { results, status: pageStatus, loadMore } = usePaginatedQuery(
    api.admin.listAllLoans,
    { status },
    { initialNumItems: 25 },
  );

  if (pageStatus === "LoadingFirstPage") return <RowsSkeleton />;

  if (results.length === 0) {
    return (
      <EmptyState
        title="No loans match this filter."
        action={
          status ? (
            <ActionButton variant="outline" onClick={onClear}>
              Clear Filters
            </ActionButton>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <LoanTable loans={results} />
      <LoanCards loans={results} />
      {pageStatus === "LoadingMore" ? (
        <div className="flex items-center gap-3 rounded-xl bg-card p-4 shadow-sm" aria-hidden="true">
          <Skeleton className="h-5 w-2/5" />
          <Skeleton className="h-5 w-1/5" />
        </div>
      ) : null}
      {pageStatus === "CanLoadMore" || pageStatus === "LoadingMore" ? (
        <div className="flex justify-center">
          <ActionButton
            variant="outline"
            pending={pageStatus === "LoadingMore"}
            pendingLabel="Loading…"
            onClick={() => loadMore(25)}
          >
            Load More
          </ActionButton>
        </div>
      ) : (
        <p className="text-center text-sm text-muted-foreground">That’s every loan.</p>
      )}
    </div>
  );
}

export function LoansTab() {
  const { searchParams, setParams } = useUrlParams();
  const status = parseStatus(searchParams.get("status"));
  const active = status ?? "all";

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Filter by status" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {FILTERS.map((f) => (
          <ActionButton
            key={f.value}
            variant={active === f.value ? "secondary" : "outline"}
            aria-pressed={active === f.value}
            className={cn("shrink-0 rounded-full", active === f.value && "font-semibold")}
            onClick={() => setParams({ status: f.value === "all" ? null : f.value })}
          >
            {f.label}
          </ActionButton>
        ))}
      </div>
      <LoansBoundary>
        <LoansList status={status} onClear={() => setParams({ status: null })} />
      </LoansBoundary>
      <AdminFooterNote />
    </div>
  );
}
