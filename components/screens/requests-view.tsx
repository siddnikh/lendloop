"use client";

import { CircleCheck } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { CancelRequestButton } from "@/components/app/loan-actions";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { LoanRow } from "@/components/screens/loan-row";
import { EmptyGuide } from "@/components/screens/mine/empty-guide";
import { borrowerNextStep, isFreshRequest, loanCountdown } from "@/components/screens/mine/loan-copy";
import { LoanSection, useLinkedSection } from "@/components/screens/mine/loan-section";
import { LoanListSkeleton, RowLastActivity } from "@/components/screens/mine/row-bits";
import { EXITING_ROW_CLASS, useExitingRows } from "@/components/screens/mine/use-exiting-rows";
import { api, type LoanView } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { plural } from "@/lib/format";
import { isActiveLoan, loanDisplayStatus } from "@/lib/labels";
import { personName } from "@/lib/people";

/** `?status=` values from when Borrowing had tabs, mapped to the section that replaced each one. */
const LEGACY_STATUS: Record<string, string> = { active: "with-you", past: "history" };

function ListSkeleton() {
  return <LoanListSkeleton count={3} label="Loading your requests" />;
}

export function RequestsSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeader title="Borrowing" />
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
            Browse similar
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
      countdown={loanCountdown(loan, display)}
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
  const result = useAppQuery(api.loans.listMyRequests, {});
  const loans = result.status === "success" ? result.data : null;
  const withYou = loans
    ? loans
        .filter((l) => l.status === "approved" && loanDisplayStatus(l) !== "approved")
        .sort((a, b) => Number(b.isOverdue) - Number(a.isOverdue) || a.endDate.localeCompare(b.endDate))
    : [];
  const booked = loans
    ? loans.filter((l) => loanDisplayStatus(l) === "approved").sort((a, b) => a.startDate.localeCompare(b.startDate))
    : [];
  const waiting = loans ? loans.filter((l) => l.status === "requested") : [];
  const past = loans ? loans.filter((l) => !isActiveLoan(l)) : [];
  const withYouRows = useExitingRows(loans ? withYou : null, "with-you");
  const bookedRows = useExitingRows(loans ? booked : null, "booked");
  const waitingRows = useExitingRows(loans ? waiting : null, "waiting");
  const pastRows = useExitingRows(loans ? past : null, "history");
  const linked = useLinkedSection(Boolean(loans && loans.length > 0), LEGACY_STATUS);

  if (result.status === "pending") {
    return (
      <>
        <PageHeader title="Borrowing" />
        <ListSkeleton />
      </>
    );
  }
  if (result.status === "error") {
    return (
      <>
        <PageHeader title="Borrowing" />
        <ErrorState title="Couldn’t load your requests" />
      </>
    );
  }

  if (result.data.length === 0) {
    return (
      <>
        <PageHeader title="Borrowing" />
        <EmptyState
          illustration="empty-requests"
          title="Nothing borrowed yet"
          body="Find something a neighbour has listed and ask to borrow it. Your requests and loans show up here."
          action={<LinkButton href="/tools">Browse tools</LinkButton>}
        />
        <EmptyGuide kind="how-borrowing-works" />
      </>
    );
  }

  const rows = (list: typeof waitingRows) =>
    list.map(({ item, exiting }) => <RequestRow key={item.id} loan={item} exiting={exiting} />);
  return (
    <>
      <PageHeader title="Borrowing" />
      <div className="space-y-10">
        <LoanSection id="with-you" title="With you" count={withYou.length} empty="Nothing borrowed right now.">
          {rows(withYouRows)}
        </LoanSection>
        <LoanSection id="booked" title="Booked" count={booked.length} empty="No bookings coming up.">
          {rows(bookedRows)}
        </LoanSection>
        <LoanSection id="waiting" title="Waiting for a reply" count={waiting.length} empty="No requests waiting. Find something to borrow in Browse.">
          {rows(waitingRows)}
        </LoanSection>
        <LoanSection
          id="history"
          title="History"
          count={past.length}
          empty="Returned, declined and cancelled requests end up here."
          collapsible
          linked={linked === "history"}
          hideLabel="Hide past requests"
          showLabel={`Show ${plural(past.length, "past request")}`}
        >
          {rows(pastRows)}
        </LoanSection>
      </div>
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
