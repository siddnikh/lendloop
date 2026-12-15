"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ApproveButton, CancelBookingButton, CancelRequestButton, DeclineButton, MarkReturnedButton } from "@/components/app/loan-actions";
import { LoanDates, LoanStatusBadge, activityLabel } from "@/components/app/loan-bits";
import { RelativeTime } from "@/components/app/relative-time";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { InlineSvg } from "@/components/brand/inline-svg";
import { stateIcons } from "@/components/brand/svg-assets";
import { CategoryTile } from "@/components/brand/category-icon";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type ActivityItem, type Id, type LoanDetail } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { isInvalidId, isNotFound } from "@/lib/errors";
import { daysBetween, formatDay, formatRange, loanDays, plural, todayUtc } from "@/lib/format";
import { daysOverdue, loanDisplayStatus } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function LoanDetailView() {
  const { id } = useParams<{ id: string }>();
  return (
    <Retryable>
      <LoanLoader loanId={id as Id<"loans">} />
    </Retryable>
  );
}

function LoanLoader({ loanId }: { loanId: Id<"loans"> }) {
  const loan = useAppQuery(api.loans.get, { loanId });
  if (loan.status === "pending") return <LoanDetailSkeleton />;
  if (loan.status === "error") {
    if (isNotFound(loan.error) || isInvalidId(loan.error)) {
      return (
        <EmptyState
          illustration="no-results"
          title="We couldn’t find that loan"
          body="It may not exist, or it isn’t one of yours."
          action={<LinkButton href="/requests">Go to My Requests</LinkButton>}
        />
      );
    }
    return <ErrorState title="Couldn’t load this loan" />;
  }
  return <LoanReady loan={loan.data} />;
}

function people(loan: LoanDetail) {
  const other = loan.counterpart.firstName;
  if (loan.myRole === "owner") return { lender: "You", borrower: other, line: `You’re lending it to ${other}` };
  if (loan.myRole === "borrower") return { lender: other, borrower: "You", line: `You’re borrowing it from ${other}` };
  return { lender: other, borrower: "The borrower", line: `Lent by ${other}` };
}

function LoanReady({ loan }: { loan: LoanDetail }) {
  const status = loanDisplayStatus(loan);
  const who = people(loan);
  const backHref = loan.myRole === "owner" ? "/incoming" : loan.myRole === "admin" ? "/admin" : "/requests";
  const backLabel = loan.myRole === "owner" ? "Incoming" : loan.myRole === "admin" ? "Admin" : "My Requests";

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <Link
        href={backHref}
        className="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {backLabel}
      </Link>

      <header className="flex items-start gap-4">
        <CategoryTile category={loan.tool.category} size="md" />
        <div className="min-w-0 space-y-2">
          <h1 className="font-display text-[1.75rem] leading-[2.125rem] font-[650] tracking-[-0.02em] break-words text-balance">
            {loan.tool.removed ? (
              loan.tool.name
            ) : (
              <Link href={`/tools/${loan.tool.id}`} className="underline-offset-4 hover:underline">
                {loan.tool.name}
              </Link>
            )}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <LoanStatusBadge loan={loan} />
            <LoanDates loan={loan} withWeekday className="text-sm text-muted-foreground" />
          </div>
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            {who.line}
            {loan.counterpart.trustedLender ? <TrustedBadge /> : null}
          </p>
          {loan.tool.removed ? <p className="text-sm text-muted-foreground">This listing has since been removed.</p> : null}
        </div>
      </header>

      <DueCard loan={loan} status={status} lender={who.lender} />

      {loan.note ? (
        <section aria-labelledby="note-heading" className="space-y-2">
          <h2 id="note-heading" className="text-base font-semibold">
            {loan.myRole === "borrower" ? "Your message" : `Message from ${loan.counterpart.firstName}`}
          </h2>
          <blockquote className="border-l-2 border-primary pl-4 whitespace-pre-line break-words text-pretty">{loan.note}</blockquote>
        </section>
      ) : null}

      {loan.status === "declined" && loan.declineReason ? (
        <section aria-labelledby="reason-heading" className="space-y-2">
          <h2 id="reason-heading" className="text-base font-semibold">
            Reason given
          </h2>
          <blockquote className="border-l-2 border-border pl-4 break-words">{loan.declineReason}</blockquote>
        </section>
      ) : null}

      <Actions loan={loan} status={status} />

      <Retryable>
        <Timeline loan={loan} />
      </Retryable>
    </div>
  );
}

function DueCard({ loan, status, lender }: { loan: LoanDetail; status: ReturnType<typeof loanDisplayStatus>; lender: string }) {
  const today = todayUtc();
  if (status !== "approved" && status !== "on_loan" && status !== "overdue") return null;
  const total = loanDays(loan.startDate, loan.endDate);
  const day = Math.min(total, Math.max(1, daysBetween(loan.startDate, today) + 1));
  let headline: string;
  if (status === "approved") {
    const inDays = daysBetween(today, loan.startDate);
    headline = `Starts ${formatDay(loan.startDate, true)} · ${inDays === 1 ? "tomorrow" : `in ${plural(inDays, "day")}`}`;
  } else if (status === "overdue") {
    headline = `Overdue by ${plural(daysOverdue(loan.endDate, today), "day")}`;
  } else {
    const left = daysBetween(today, loan.endDate);
    headline = `Due back ${formatDay(loan.endDate, true)} · ${left === 0 ? "today" : left === 1 ? "tomorrow" : `in ${plural(left, "day")}`}`;
  }
  return (
    <section
      aria-label="Due date"
      className={cn("space-y-3 rounded-xl p-5 shadow-sm", status === "overdue" ? "bg-status-overdue text-status-overdue-foreground" : "bg-card")}
    >
      <p className="text-lg font-semibold tabular-nums">{headline}</p>
      {status !== "approved" ? (
        <Progress value={(day / total) * 100} aria-label={`Day ${day} of ${total}`} />
      ) : null}
      {loan.myRole === "borrower" && status !== "approved" ? (
        <p className="text-sm">Hand it back to {lender}. They’ll mark it returned.</p>
      ) : null}
    </section>
  );
}

function Actions({ loan, status }: { loan: LoanDetail; status: ReturnType<typeof loanDisplayStatus> }) {
  const buttons: React.ReactNode[] = [];
  if (loan.myRole === "owner" && loan.status === "requested") {
    buttons.push(<ApproveButton key="approve" loan={loan} className="flex-1 sm:flex-none" />);
    buttons.push(<DeclineButton key="decline" loan={loan} className="flex-1 sm:flex-none" />);
  }
  if (loan.myRole === "owner" && (status === "on_loan" || status === "overdue")) {
    buttons.push(
      <MarkReturnedButton key="return" loan={loan} variant={status === "overdue" ? "default" : "outline"} className="w-full sm:w-auto" />,
    );
  }
  if (loan.myRole === "owner" && status === "approved") {
    buttons.push(<CancelBookingButton key="cancel-booking" loan={loan} variant="outline" className="w-full sm:w-auto" />);
  }
  if (loan.myRole === "borrower" && (loan.status === "requested" || status === "approved")) {
    buttons.push(<CancelRequestButton key="cancel" loan={loan} variant="outline" className="w-full sm:w-auto" />);
  }
  if (buttons.length === 0) return null;
  return (
    <div className="space-y-2">
      {loan.conflict ? (
        <p className="text-sm text-warning">These dates overlap a loan you’ve already approved, so this request can’t be approved.</p>
      ) : null}
      <div className="flex gap-2">{buttons}</div>
    </div>
  );
}

type TimelineEntry = {
  key: string;
  at: number;
  icon: keyof typeof stateIcons;
  text: string;
  automation?: ActivityItem;
};

function cancelledText(loan: LoanDetail, owner: string, borrower: string) {
  switch (loan.cancelReason) {
    case "owner":
      return `${owner} cancelled the booking`;
    case "borrower":
      return `${borrower} cancelled the request`;
    case "listing_removed":
      return "The listing was removed, so the request was cancelled";
    case "expired":
      return "The request expired before anyone replied";
    default:
      return "The request was cancelled";
  }
}

function lifecycle(loan: LoanDetail): TimelineEntry[] {
  const other = loan.counterpart.firstName;
  const owner = loan.myRole === "owner" ? "You" : loan.myRole === "borrower" ? other : "The lender";
  const borrower = loan.myRole === "borrower" ? "You" : loan.myRole === "owner" ? other : "The borrower";
  const entries: TimelineEntry[] = [
    {
      key: "requested",
      at: loan.requestedAt,
      icon: "requested",
      text: `${borrower} asked to borrow it for ${formatRange(loan.startDate, loan.endDate)}`,
    },
  ];
  if (loan.decidedAt !== undefined && (loan.status === "approved" || loan.status === "returned")) {
    entries.push({ key: "approved", at: loan.decidedAt, icon: "on-loan", text: `${owner} approved the request` });
  }
  if (loan.decidedAt !== undefined && loan.status === "declined") {
    entries.push({ key: "declined", at: loan.decidedAt, icon: "declined", text: `${owner} declined the request` });
  }
  if (loan.cancelledAt !== undefined) {
    entries.push({ key: "cancelled", at: loan.cancelledAt, icon: "declined", text: cancelledText(loan, owner, borrower) });
  }
  if (loan.returnedAt !== undefined) {
    entries.push({ key: "returned", at: loan.returnedAt, icon: "returned", text: `${owner} marked it returned` });
  }
  return entries;
}

function automationText(item: ActivityItem, loan: LoanDetail) {
  if (item.kind === "reminder") {
    const to = loan.myRole === "borrower" ? "you" : loan.myRole === "owner" ? loan.counterpart.firstName : "the borrower";
    return item.status === "sent" ? `Overdue reminder sent to ${to}` : `Overdue reminder to ${to} failed`;
  }
  if (item.kind === "delivery_failure") return "A notification couldn’t be delivered. It’s logged for an admin to retry.";
  return item.status === "sent" ? "Discord notification sent" : "Discord notification failed";
}

function Timeline({ loan }: { loan: LoanDetail }) {
  const activity = useAppQuery(api.activity.forLoan, { loanId: loan.id });

  if (activity.status === "pending") {
    return (
      <section aria-labelledby="activity-heading" className="space-y-4">
        <h2 id="activity-heading" className="text-base font-semibold">
          Activity
        </h2>
        <div className="space-y-4" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-7 rounded-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (activity.status === "error") {
    return <ErrorState title="Couldn’t load activity" className="py-6" />;
  }

  const automation: TimelineEntry[] = activity.data.map((item, i) => ({
    key: `auto-${i}-${item.occurredAt}`,
    at: item.occurredAt,
    icon: item.kind === "reminder" ? "overdue" : "reminder-sent",
    text: automationText(item, loan),
    automation: item,
  }));
  const entries = [...lifecycle(loan), ...automation].sort((a, b) => b.at - a.at);

  return (
    <section aria-labelledby="activity-heading" className="space-y-4">
      <h2 id="activity-heading" className="text-base font-semibold">
        Activity
      </h2>
      <ol className="relative space-y-5 before:absolute before:top-3 before:bottom-3 before:left-[13px] before:w-px before:bg-border">
        {entries.map((entry) => {
          const failed = entry.automation ? activityLabel(entry.automation).failed : false;
          return (
            <li key={entry.key} className="relative flex gap-3">
              <span
                className={cn(
                  "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full",
                  failed ? "bg-status-overdue text-status-overdue-foreground" : "bg-accent text-foreground",
                )}
              >
                <InlineSvg strokeIcon asset={stateIcons[entry.icon]} className="size-3.5" />
              </span>
              <div className="min-w-0 space-y-1 pt-0.5">
                <p className={cn("text-sm text-pretty", failed && "text-warning")}>{entry.text}</p>
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <RelativeTime ms={entry.at} />
                  {entry.automation ? (
                    <>
                      <span className="rounded-full bg-secondary px-2 py-0.5 font-medium text-secondary-foreground">Automated</span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 font-medium",
                          failed ? "bg-status-overdue text-status-overdue-foreground" : "bg-status-available text-status-available-foreground",
                        )}
                      >
                        {failed ? "Failed" : "Sent"}
                      </span>
                    </>
                  ) : null}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {automation.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No automated activity yet. Notifications and reminders for this loan will show here.
        </p>
      ) : null}
    </section>
  );
}

export function LoanDetailSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-8" aria-busy="true" aria-label="Loading loan">
      <Skeleton className="h-10 w-32" />
      <div className="flex gap-4">
        <Skeleton className="size-12 rounded-sm" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-6 w-48 rounded-full" />
          <Skeleton className="h-4 w-40" />
        </div>
      </div>
      <Skeleton className="h-24 rounded-xl" />
      <div className="space-y-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-7 rounded-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}
