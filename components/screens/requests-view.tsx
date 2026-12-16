"use client";

import { CircleCheck } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { CancelRequestButton } from "@/components/app/loan-actions";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { UrlTabs, useUrlTab } from "@/components/app/url-tabs";
import { LoanRow } from "@/components/screens/loan-row";
import { EmptyGuide } from "@/components/screens/mine/empty-guide";
import { borrowerNextStep, isFreshRequest, lentOutOrder } from "@/components/screens/mine/loan-copy";
import { LoanListSkeleton, RowLastActivity } from "@/components/screens/mine/row-bits";
import { EXITING_ROW_CLASS, useExitingRows } from "@/components/screens/mine/use-exiting-rows";
import { api, type LoanView } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { isActiveLoan, loanDisplayStatus } from "@/lib/labels";
import { personName } from "@/lib/people";

const TABS = ["active", "past"] as const;
type Tab = (typeof TABS)[number];

function ListSkeleton() {
  return <LoanListSkeleton count={3} label="Loading your requests" />;
}

export function RequestsSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeader title="My Requests" />
      <ListSkeleton />
    </div>
  );
}

function RequestRow({ loan, exiting }: { loan: LoanView; exiting?: boolean }) {
  const display = loanDisplayStatus(loan);
  const justSent = display === "requested" && isFreshRequest(loan.requestedAt);
  const next = justSent ? (
    <span className="inline-flex items-center gap-1.5 font-medium text-success">
      <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
      Request sent to {personName(loan.counterpart, "lender")} · they’ll get a ping
    </span>
  ) : (
    borrowerNextStep(loan, display)
  );
  const cancellable = display === "requested" || display === "approved";

  const actions =
    cancellable || display === "declined" ? (
      <>
        {cancellable ? <CancelRequestButton loan={loan} variant="outline" className="w-full sm:w-auto" /> : null}
        {display === "declined" && !loan.tool.removed ? (
          <LinkButton href={`/tools?category=${loan.tool.category}`} variant="outline" className="w-full sm:w-auto">
            Browse Similar
          </LinkButton>
        ) : null}
      </>
    ) : null;

  const extras =
    display === "overdue" || loan.declineReason || (loan.tool.removed && display !== "cancelled") ? (
      <div className="space-y-2">
        {display === "overdue" ? <RowLastActivity item={loan.lastActivity} /> : null}
        {display === "declined" && loan.declineReason ? (
          <blockquote className="rounded-xl bg-muted px-3 py-2 break-words">“{loan.declineReason}”</blockquote>
        ) : null}
        {loan.tool.removed && display !== "cancelled" ? (
          <p className="text-muted-foreground">This listing has since been removed.</p>
        ) : null}
      </div>
    ) : null;

  return (
    <LoanRow
      loan={loan}
      counterpartRole="lender"
      nextStep={next}
      urgent={display === "overdue"}
      actions={actions}
      inert={exiting || undefined}
      aria-hidden={exiting || undefined}
      className={exiting ? EXITING_ROW_CLASS : undefined}
    >
      {extras}
    </LoanRow>
  );
}

function RequestsContent() {
  const [tab, setTab] = useUrlTab<Tab>("status", TABS, "active");
  const result = useAppQuery(api.loans.listMyRequests, {});
  const loans = result.status === "success" ? result.data : null;
  const active = loans
    ? lentOutOrder(loans.filter(isActiveLoan), (l) => loanDisplayStatus(l) === "overdue")
    : [];
  const past = loans ? loans.filter((l) => !isActiveLoan(l)) : [];
  const visible = tab === "active" ? active : past;
  const rows = useExitingRows(loans ? visible : null, tab);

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

  if (result.data.length === 0) {
    return (
      <>
        <PageHeader title="My Requests" />
        <EmptyState
          illustration="empty-requests"
          title="No requests yet"
          body="Find something a neighbour has listed and ask to borrow it. You’ll track every request here."
          action={<LinkButton href="/tools">Browse Tools</LinkButton>}
        />
        <EmptyGuide kind="how-borrowing-works" />
      </>
    );
  }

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
      {rows.length === 0 ? (
        tab === "active" ? (
          <>
            <EmptyState
              size="compact"
              illustration="empty-requests"
              title="Nothing on the go"
              body="Find something to borrow. Requests you send show up here until the tool is back home."
              action={<LinkButton href="/tools">Browse Tools</LinkButton>}
            />
            <EmptyGuide kind="how-borrowing-works" />
          </>
        ) : (
          <EmptyState
            size="compact"
            illustration="empty-requests"
            title="No past requests yet"
            body="Finished, declined and cancelled requests end up here."
            action={
              <LinkButton href="/requests" variant="outline">
                View Active Requests
              </LinkButton>
            }
          />
        )
      ) : (
        <ul className="max-w-3xl space-y-3">
          {rows.map(({ item, exiting }) => (
            <RequestRow key={item.id} loan={item} exiting={exiting} />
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
