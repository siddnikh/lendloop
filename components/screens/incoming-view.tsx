"use client";

import { ApproveButton, CancelBookingButton, DeclineButton, MarkReturnedButton } from "@/components/app/loan-actions";
import { PageHeader } from "@/components/app/page-header";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { LoanRow } from "@/components/screens/loan-row";
import { EmptyGuide } from "@/components/screens/mine/empty-guide";
import { lenderNextStep, loanCountdown, noteOf } from "@/components/screens/mine/loan-copy";
import { LoanSection, useLinkedSection } from "@/components/screens/mine/loan-section";
import { LoanListSkeleton, PlainTime, RowLastActivity } from "@/components/screens/mine/row-bits";
import { EXITING_ROW_CLASS, useExitingRows } from "@/components/screens/mine/use-exiting-rows";
import { api, type LoanView } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { loanDisplayStatus } from "@/lib/labels";
import { plural } from "@/lib/format";
import { personName } from "@/lib/people";

/** `?status=` values from when Lending had tabs, mapped to the section that replaced each one. */
const LEGACY_STATUS: Record<string, string> = { pending: "reply", out: "out", history: "history" };

const FULL = "w-full sm:w-auto";

function ListSkeleton() {
  return <LoanListSkeleton count={2} label="Loading incoming requests" />;
}

export function IncomingSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeader title="Lending" />
      <ListSkeleton />
    </div>
  );
}

function Quote({ children, label }: { children: string; label: string }) {
  return (
    <figure className="space-y-1">
      <figcaption className="text-xs font-medium text-muted-foreground">{label}</figcaption>
      <blockquote className="rounded-xl bg-muted px-3 py-2 whitespace-pre-line break-words text-foreground">
        “{children}”
      </blockquote>
    </figure>
  );
}

function rowActions(loan: LoanView, display: ReturnType<typeof loanDisplayStatus>, hasNote: boolean) {
  if (display === "requested") {
    return (
      <>
        <ApproveButton loan={loan} className={FULL} />
        <DeclineButton loan={loan} className={FULL} />
        {hasNote ? null : (
          <LinkButton href={`/loans/${loan.id}`} variant="ghost" className={FULL}>
            View request
          </LinkButton>
        )}
      </>
    );
  }
  if (display === "approved") return <CancelBookingButton loan={loan} variant="outline" className={FULL} />;
  if (display === "on_loan" || display === "overdue") return <MarkReturnedButton loan={loan} className={FULL} />;
  return null;
}

function IncomingRow({ loan, exiting }: { loan: LoanView; exiting?: boolean }) {
  const display = loanDisplayStatus(loan);
  const note = noteOf(loan);
  const next = lenderNextStep(loan, display);
  const borrower = personName(loan.counterpart, "borrower", { capitalize: true });
  const quote = display === "requested" ? note : display === "declined" ? loan.declineReason : undefined;
  const hasExtras = Boolean(quote) || display === "overdue" || (display === "requested" && loan.conflict);

  return (
    <LoanRow
      loan={loan}
      counterpartRole="borrower"
      nextStep={
        display === "requested" ? (
          <span className="text-muted-foreground">
            Requested <PlainTime ms={loan.requestedAt} />
          </span>
        ) : (
          next
        )
      }
      countdown={loanCountdown(loan, display)}
      urgent={display === "overdue"}
      actions={rowActions(loan, display, Boolean(note))}
      inert={exiting || undefined}
      aria-hidden={exiting || undefined}
      className={exiting ? EXITING_ROW_CLASS : undefined}
    >
      {hasExtras ? (
      <div className="space-y-2">
        {display === "requested" && note ? <Quote label={`${borrower} wrote`}>{note}</Quote> : null}
        {display === "overdue" ? <RowLastActivity item={loan.lastActivity} /> : null}
        {display === "declined" && loan.declineReason ? <Quote label="Your reason">{loan.declineReason}</Quote> : null}
        {display === "requested" && loan.conflict ? (
          <p className="font-medium text-warning">Clashes with an approved booking, or the tool is still out on an overdue loan.</p>
        ) : null}
      </div>
      ) : null}
    </LoanRow>
  );
}

function IncomingContent() {
  const result = useAppQuery(api.loans.listIncoming, {});
  const loans = result.status === "success" ? result.data : null;
  const pending = loans ? loans.filter((l) => l.status === "requested") : [];
  const live = loans ? loans.filter((l) => l.status === "approved") : [];
  const out = live
    .filter((l) => loanDisplayStatus(l) !== "approved")
    .sort((a, b) => Number(b.isOverdue) - Number(a.isOverdue) || a.endDate.localeCompare(b.endDate));
  const booked = live.filter((l) => loanDisplayStatus(l) === "approved").sort((a, b) => a.startDate.localeCompare(b.startDate));
  const history = loans ? loans.filter((l) => l.status !== "requested" && l.status !== "approved") : [];
  const pendingRows = useExitingRows(loans ? pending : null, "reply");
  const outRows = useExitingRows(loans ? out : null, "out");
  const bookedRows = useExitingRows(loans ? booked : null, "booked");
  const historyRows = useExitingRows(loans ? history : null, "history");
  const linked = useLinkedSection(Boolean(loans && loans.length > 0), LEGACY_STATUS);

  if (result.status === "pending") {
    return (
      <>
        <PageHeader title="Lending" />
        <ListSkeleton />
      </>
    );
  }
  if (result.status === "error") {
    return (
      <>
        <PageHeader title="Lending" />
        <ErrorState title="Couldn’t load incoming requests" />
      </>
    );
  }

  if (result.data.length === 0) {
    return (
      <>
        <PageHeader title="Lending" />
        <EmptyState
          illustration="empty-incoming"
          title="No one’s asked yet"
          body="Requests for your tools land here, and we’ll ping you on Discord too."
          action={<LinkButton href="/tools/new">List a tool</LinkButton>}
          secondaryAction={
            <LinkButton href="/listings" variant="outline">
              Go to My tools
            </LinkButton>
          }
        />
        <EmptyGuide kind="get-requests" />
      </>
    );
  }

  const rows = (list: typeof pendingRows) =>
    list.map(({ item, exiting }) => <IncomingRow key={item.id} loan={item} exiting={exiting} />);
  return (
    <>
      <PageHeader title="Lending" />
      <div className="space-y-10">
        <LoanSection id="reply" title="Needs your reply" count={pending.length} empty="All caught up. New requests land here, and we’ll ping you on Discord too.">
          {rows(pendingRows)}
        </LoanSection>
        <LoanSection id="out" title="Out with neighbours" count={out.length} empty="Nothing is out with a neighbour right now.">
          {rows(outRows)}
        </LoanSection>
        <LoanSection id="booked" title="Booked" count={booked.length} empty="No bookings coming up.">
          {rows(bookedRows)}
        </LoanSection>
        <LoanSection
          id="history"
          title="History"
          count={history.length}
          empty="Returned, declined and cancelled requests end up here."
          collapsible
          linked={linked === "history"}
          hideLabel="Hide past loans"
          showLabel={`Show ${plural(history.length, "past loan")}`}
        >
          {rows(historyRows)}
        </LoanSection>
      </div>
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
