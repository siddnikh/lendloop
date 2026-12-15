"use client";

import { LastActivity, LoanRowSkeleton } from "@/components/app/loan-bits";
import { ApproveButton, CancelBookingButton, DeclineButton, MarkReturnedButton } from "@/components/app/loan-actions";
import { PageHeader } from "@/components/app/page-header";
import { RelativeTime } from "@/components/app/relative-time";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { UrlTabs, useUrlTab } from "@/components/app/url-tabs";
import { LoanRow, sortOverdueFirst } from "@/components/screens/loan-row";
import { api, type LoanView } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { formatDay, plural } from "@/lib/format";
import { daysOverdue, loanDisplayStatus } from "@/lib/labels";

const TABS = ["pending", "out", "history"] as const;
type Tab = (typeof TABS)[number];

function ListSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading incoming requests">
      {Array.from({ length: 2 }, (_, i) => (
        <LoanRowSkeleton key={i} />
      ))}
    </div>
  );
}

export function IncomingSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeader title="Incoming Requests" />
      <ListSkeleton />
    </div>
  );
}

function IncomingRow({ loan }: { loan: LoanView }) {
  const display = loanDisplayStatus(loan);
  const full = "w-full sm:w-auto";

  if (display === "requested") {
    return (
      <LoanRow
        loan={loan}
        counterpartRole="Borrower"
        actions={
          <>
            <ApproveButton loan={loan} className={full} />
            <DeclineButton loan={loan} className={full} />
          </>
        }
      >
        <div className="space-y-1 text-sm">
          <p className="text-muted-foreground">
            Requested <RelativeTime ms={loan.requestedAt} />
          </p>
          {loan.conflict ? <p className="text-warning">Overlaps a loan you’ve already approved</p> : null}
        </div>
      </LoanRow>
    );
  }

  if (display === "approved") {
    return (
      <LoanRow
        loan={loan}
        counterpartRole="Borrower"
        actions={<CancelBookingButton loan={loan} variant="outline" className={full} />}
      >
        <p className="text-sm text-muted-foreground">Starts {formatDay(loan.startDate, true)}</p>
      </LoanRow>
    );
  }

  if (display === "on_loan" || display === "overdue") {
    const overdue = display === "overdue";
    return (
      <LoanRow
        loan={loan}
        counterpartRole="Borrower"
        actions={
          <MarkReturnedButton loan={loan} variant={overdue ? "default" : "outline"} className={full} />
        }
      >
        <div className="text-sm text-pretty">
          {overdue ? (
            <>
              Overdue by {plural(daysOverdue(loan.endDate), "day")}.
              <LastActivity item={loan.lastActivity} className="block" />
            </>
          ) : (
            `Due back ${formatDay(loan.endDate, true)}`
          )}
        </div>
      </LoanRow>
    );
  }

  return <LoanRow loan={loan} counterpartRole="Borrower" />;
}

function IncomingContent() {
  const [tab, setTab] = useUrlTab<Tab>("status", TABS, "pending");
  const result = useAppQuery(api.loans.listIncoming, {});

  if (result.status === "pending") {
    return (
      <>
        <PageHeader title="Incoming Requests" />
        <ListSkeleton />
      </>
    );
  }
  if (result.status === "error") {
    return (
      <>
        <PageHeader title="Incoming Requests" />
        <ErrorState title="Couldn’t load incoming requests" />
      </>
    );
  }

  const loans = result.data;
  if (loans.length === 0) {
    return (
      <>
        <PageHeader title="Incoming Requests" />
        <EmptyState
          illustration="empty-incoming"
          title="No one’s asked yet"
          body="Requests for your tools land here. You’ll also get a Discord notification."
          action={<LinkButton href="/listings">View My Listings</LinkButton>}
        />
      </>
    );
  }

  const pending = loans.filter((l) => l.status === "requested");
  const out = sortOverdueFirst(loans.filter((l) => l.status === "approved"));
  const history = loans.filter((l) => l.status !== "requested" && l.status !== "approved");
  const visible = tab === "pending" ? pending : tab === "out" ? out : history;
  const emptyCopy =
    tab === "pending"
      ? "Nothing needs a reply."
      : tab === "out"
        ? "Nothing is out on loan."
        : "Nothing in the history yet.";

  return (
    <>
      <PageHeader title="Incoming Requests" />
      <UrlTabs
        label="Request status"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "pending", label: "Needs Reply", count: pending.length },
          { value: "out", label: "On Loan", count: out.length },
          { value: "history", label: "History", count: history.length },
        ]}
      />
      {visible.length === 0 ? (
        <EmptyState className="py-8" title={emptyCopy} />
      ) : (
        <ul className="space-y-3">
          {visible.map((loan) => (
            <IncomingRow key={loan.id} loan={loan} />
          ))}
        </ul>
      )}
    </>
  );
}

export function IncomingView() {
  return (
    <div className="space-y-6">
      <Retryable>
        <IncomingContent />
      </Retryable>
    </div>
  );
}
