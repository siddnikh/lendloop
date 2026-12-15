"use client";

import { PageHeader } from "@/components/app/page-header";
import { CancelRequestButton } from "@/components/app/loan-actions";
import { LastActivity, LoanRowSkeleton } from "@/components/app/loan-bits";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { UrlTabs, useUrlTab } from "@/components/app/url-tabs";
import { LoanRow, sortOverdueFirst } from "@/components/screens/loan-row";
import { api, type LoanView } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { formatDay, plural } from "@/lib/format";
import { daysOverdue, loanDisplayStatus } from "@/lib/labels";

const TABS = ["active", "past"] as const;
type Tab = (typeof TABS)[number];

function ListSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading your requests">
      {Array.from({ length: 3 }, (_, i) => (
        <LoanRowSkeleton key={i} />
      ))}
    </div>
  );
}

export function RequestsSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeader title="My Requests" />
      <ListSkeleton />
    </div>
  );
}

function RequestRow({ loan }: { loan: LoanView }) {
  const name = loan.counterpart.firstName;
  const display = loanDisplayStatus(loan);
  let context: React.ReactNode = null;
  let cancellable = false;

  if (display === "requested") {
    context = `Waiting for ${name}`;
    cancellable = true;
  } else if (display === "approved") {
    context = `Approved · starts ${formatDay(loan.startDate, true)}. Arrange pickup with ${name}.`;
    cancellable = true;
  } else if (display === "on_loan") {
    context = `Due back ${formatDay(loan.endDate, true)}`;
  } else if (display === "overdue") {
    context = (
      <>
        Overdue by {plural(daysOverdue(loan.endDate), "day")}. Please return it to {name}.{" "}
        <LastActivity item={loan.lastActivity} className="block" />
      </>
    );
  } else if (display === "declined") {
    context = (
      <>
        {name} couldn’t lend it this time.
        {loan.declineReason ? <span className="mt-1 block italic">“{loan.declineReason}”</span> : null}
      </>
    );
  } else if (display === "cancelled") {
    context =
      loan.cancelReason === "owner"
        ? `${name} cancelled the booking.`
        : loan.cancelReason === "listing_removed"
          ? "Cancelled because the listing was removed."
          : loan.cancelReason === "expired"
            ? `Expired. ${name} didn’t reply before the start date.`
            : "Cancelled";
  } else if (display === "returned") {
    context = "Returned";
  }

  const actions =
    cancellable || display === "declined" ? (
      <>
        {cancellable ? <CancelRequestButton loan={loan} className="w-full sm:w-auto" /> : null}
        {display === "declined" ? (
          <LinkButton
            href={`/tools?category=${loan.tool.category}`}
            variant="outline"
            className="w-full sm:w-auto"
          >
            Browse Similar
          </LinkButton>
        ) : null}
      </>
    ) : null;

  return (
    <LoanRow loan={loan} counterpartRole="Lender" actions={actions}>
      <div className="text-sm text-pretty">
        {context}
        {loan.tool.removed ? <p className="mt-1 text-muted-foreground">This listing was removed</p> : null}
      </div>
    </LoanRow>
  );
}

function RequestsContent() {
  const [tab, setTab] = useUrlTab<Tab>("status", TABS, "active");
  const result = useAppQuery(api.loans.listMyRequests, {});

  if (result.status === "pending") {
    return (
      <>
        <PageHeader title="My Requests" />
        <ListSkeleton />
      </>
    );
  }
  if (result.status === "error") {
    return (
      <>
        <PageHeader title="My Requests" />
        <ErrorState title="Couldn’t load your requests" />
      </>
    );
  }

  const loans = result.data;
  if (loans.length === 0) {
    return (
      <>
        <PageHeader title="My Requests" />
        <EmptyState
          illustration="empty-requests"
          title="No requests yet"
          body="When you ask to borrow something, you’ll track it here."
          action={<LinkButton href="/tools">Browse Tools</LinkButton>}
        />
      </>
    );
  }

  const active = sortOverdueFirst(loans.filter((l) => l.status === "requested" || l.status === "approved"));
  const past = loans.filter((l) => l.status !== "requested" && l.status !== "approved");
  const visible = tab === "active" ? active : past;

  return (
    <>
      <PageHeader title="My Requests" />
      <UrlTabs
        label="Request status"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "active", label: "Active", count: active.length },
          { value: "past", label: "Past", count: past.length },
        ]}
      />
      {visible.length === 0 ? (
        <EmptyState
          className="py-8"
          title={tab === "active" ? "Nothing active right now." : "Nothing in the past yet."}
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((loan) => (
            <RequestRow key={loan.id} loan={loan} />
          ))}
        </ul>
      )}
    </>
  );
}

export function RequestsView() {
  return (
    <div className="space-y-6">
      <Retryable>
        <RequestsContent />
      </Retryable>
    </div>
  );
}
