"use client";

import { ApproveButton, CancelBookingButton, DeclineButton, MarkReturnedButton } from "@/components/app/loan-actions";
import { PageHeader } from "@/components/app/page-header";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { UrlTabs, useUrlTab } from "@/components/app/url-tabs";
import { LoanRow } from "@/components/screens/loan-row";
import { EmptyGuide } from "@/components/screens/mine/empty-guide";
import { lenderNextStep, lentOutOrder, noteOf } from "@/components/screens/mine/loan-copy";
import { LoanListSkeleton, PlainTime, RowLastActivity } from "@/components/screens/mine/row-bits";
import { EXITING_ROW_CLASS, useExitingRows } from "@/components/screens/mine/use-exiting-rows";
import { api, type LoanView } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { loanDisplayStatus } from "@/lib/labels";
import { personName } from "@/lib/people";

const TABS = ["pending", "out", "history"] as const;
type Tab = (typeof TABS)[number];

const FULL = "w-full sm:w-auto";

function ListSkeleton() {
  return <LoanListSkeleton count={2} label="Loading incoming requests" />;
}

export function IncomingSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeader title="Incoming Requests" />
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
            View Request
          </LinkButton>
        )}
      </>
    );
  }
  if (display === "approved") return <CancelBookingButton loan={loan} variant="outline" className={FULL} />;
  if (display === "on_loan" || display === "overdue") {
    return <MarkReturnedButton loan={loan} variant={display === "overdue" ? "default" : "outline"} className={FULL} />;
  }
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

type EmptyCopy = {
  title: string;
  body: string;
  action: React.ReactNode;
  secondaryAction?: React.ReactNode;
  tips?: boolean;
};

const EMPTY: Record<Tab, EmptyCopy> = {
  pending: {
    title: "All caught up",
    body: "New requests for your tools land here. You’ll also get a Discord notification.",
    action: <LinkButton href="/tools/new">List a Tool</LinkButton>,
    secondaryAction: (
      <LinkButton href="/listings" variant="outline">
        View My Listings
      </LinkButton>
    ),
    tips: true,
  },
  out: {
    title: "Nothing lent out right now",
    body: "Approved bookings and tools that are out with a neighbour show up here.",
    action: (
      <LinkButton href="/listings" variant="outline">
        View My Listings
      </LinkButton>
    ),
  },
  history: {
    title: "No history yet",
    body: "Returned, declined and cancelled requests end up here.",
    action: (
      <LinkButton href="/incoming" variant="outline">
        View Needs Reply
      </LinkButton>
    ),
  },
};

function IncomingContent() {
  const [tab, setTab] = useUrlTab<Tab>("status", TABS, "pending");
  const result = useAppQuery(api.loans.listIncoming, {});
  const loans = result.status === "success" ? result.data : null;
  const pending = loans ? loans.filter((l) => l.status === "requested") : [];
  const out = loans
    ? lentOutOrder(
        loans.filter((l) => l.status === "approved"),
        (l) => l.isOverdue,
      )
    : [];
  const history = loans ? loans.filter((l) => l.status !== "requested" && l.status !== "approved") : [];
  const visible = tab === "pending" ? pending : tab === "out" ? out : history;
  const rows = useExitingRows(loans ? visible : null, tab);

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

  if (result.data.length === 0) {
    return (
      <>
        <PageHeader title="Incoming Requests" />
        <EmptyState
          illustration="empty-incoming"
          title="No one’s asked yet"
          body="Requests for your tools land here, and you’ll get a Discord notification too."
          action={<LinkButton href="/tools/new">List a Tool</LinkButton>}
          secondaryAction={
            <LinkButton href="/listings" variant="outline">
              View My Listings
            </LinkButton>
          }
        />
        <EmptyGuide kind="get-requests" />
      </>
    );
  }

  const empty = EMPTY[tab];
  return (
    <>
      <PageHeader title="Incoming Requests" />
      <UrlTabs
        label="Request status"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "pending", label: "Needs Reply", count: pending.length },
          { value: "out", label: "Lent Out", count: out.length },
          { value: "history", label: "History", count: history.length },
        ]}
      />
      {rows.length === 0 ? (
        <>
          <EmptyState
            size="compact"
            illustration="empty-incoming"
            title={empty.title}
            body={empty.body}
            action={empty.action}
            secondaryAction={empty.secondaryAction}
          />
          {empty.tips ? <EmptyGuide kind="get-requests" /> : null}
        </>
      ) : (
        <ul className="max-w-3xl space-y-3">
          {rows.map(({ item, exiting }) => (
            <IncomingRow key={item.id} loan={item} exiting={exiting} />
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
