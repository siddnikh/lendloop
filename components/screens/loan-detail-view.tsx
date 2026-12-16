"use client";

import { ArrowRight, CircleX, Clock, Inbox, type LucideIcon, Undo2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ApproveButton, CancelBookingButton, CancelRequestButton, DeclineButton, MarkReturnedButton } from "@/components/app/loan-actions";
import { BackLink } from "@/components/app/back-link";
import { LoanStatusBadge, activityLabel } from "@/components/app/loan-bits";
import { LoanJourney } from "@/components/app/loan-journey";
import { MemberSince } from "@/components/app/member-since";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { StickyActionBar } from "@/components/app/sticky-action-bar";
import { RelativeTime } from "@/components/app/relative-time";
import { RequestSentNotice } from "@/components/app/request-sent-notice";
import { Retryable } from "@/components/app/retryable";
import { useMyImageUrl } from "@/components/app/session";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { InlineSvg } from "@/components/brand/inline-svg";
import { stateIcons } from "@/components/brand/svg-assets";
import { ToolPhoto } from "@/components/brand/tool-photo";
import { dueCardBody, journeyHints, loanCountdown, loanStatusCopy, type StatusTone } from "@/components/screens/mine/loan-copy";
import { COUNTDOWN_TONE } from "@/components/screens/mine/row-bits";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type ActivityItem, type Id, type LoanDetail } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { isInvalidId, isNotFound } from "@/lib/errors";
import { daysBetween, formatDay, formatRange, loanDays, plural, todayUtc } from "@/lib/format";
import { loanDisplayStatus } from "@/lib/labels";
import { personName } from "@/lib/people";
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
          action={<LinkButton href="/requests">Go to Borrowing</LinkButton>}
        />
      );
    }
    return <ErrorState title="Couldn’t load this loan" />;
  }
  return <LoanReady loan={loan.data} />;
}

type Status = ReturnType<typeof loanDisplayStatus>;

type Avatar = { name: string; you: boolean; imageUrl: string | null };

function people(loan: LoanDetail, myImageUrl: string | null) {
  const lender = personName(loan.counterpart, "lender");
  const borrower = personName(loan.counterpart, "borrower");
  const them: Avatar = { name: loan.counterpart.firstName, you: false, imageUrl: loan.counterpart.imageUrl ?? null };
  const you: Avatar = { name: "You", you: true, imageUrl: myImageUrl };
  if (loan.myRole === "owner") {
    return { lender: "You", borrower, verb: "Lending to", name: borrower, avatars: [you, them] };
  }
  if (loan.myRole === "borrower") {
    return { lender, borrower: "You", verb: "Borrowing from", name: lender, avatars: [them, you] };
  }
  return { lender, borrower: "the borrower", verb: "Lent by", name: lender, avatars: [them] };
}

/** Lender and borrower overlap like the two logo rings. */
function PeopleMark({ avatars }: { avatars: Avatar[] }) {
  return (
    <span className="flex shrink-0 -space-x-2" aria-hidden="true">
      {avatars.map((a, i) => (
        <NeighbourAvatar
          key={`${a.name}-${i}`}
          name={a.name}
          you={a.you}
          imageUrl={a.imageUrl}
          size="md"
          className="size-8 text-xs ring-2 ring-background"
        />
      ))}
    </span>
  );
}

function LoanReady({ loan }: { loan: LoanDetail }) {
  const status = loanDisplayStatus(loan);
  const myImageUrl = useMyImageUrl();
  const who = people(loan, myImageUrl);
  const backHref = loan.myRole === "owner" ? "/incoming" : loan.myRole === "admin" ? "/admin" : "/requests";
  const backLabel = loan.myRole === "owner" ? "Lending" : loan.myRole === "admin" ? "Admin" : "Borrowing";

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <BackLink href={backHref} label={backLabel} />

      <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
        <ToolPhoto
          photoUrl={loan.tool.photoUrl}
          category={loan.tool.category}
          name={loan.tool.name}
          className="aspect-[3/2] rounded-3xl shadow-sm sm:aspect-[4/3] sm:w-[280px]"
          sizes="(min-width: 640px) 280px, 100vw"
          priority
          labelStock
        />
        <div className="min-w-0 space-y-3">
          <h1 className="font-display text-[1.75rem] leading-[2.125rem] font-[650] tracking-[-0.02em] break-words text-balance">
            {loan.tool.removed ? (
              loan.tool.name
            ) : (
              <Link href={`/tools/${loan.tool.id}`} className="underline-offset-4 hover:underline">
                {loan.tool.name}
              </Link>
            )}
          </h1>
          <LoanStatusBadge loan={loan} />
          <DateBlock startDate={loan.startDate} endDate={loan.endDate} />
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-base">
            <PeopleMark avatars={who.avatars} />
            <span>
              <span className="text-muted-foreground">{who.verb} </span>
              <span className="font-semibold">{who.name}</span>
            </span>
            {loan.counterpart.trustedLender ? <TrustedBadge /> : null}
            <MemberSince ms={loan.counterpart.memberSince} compact />
          </p>
          {loan.tool.removed ? <p className="text-sm text-muted-foreground">This listing has since been removed.</p> : null}
        </div>
      </header>

      <StatusPanel loan={loan} status={status} />

      <DueCard loan={loan} status={status} />

      {status !== "declined" && status !== "cancelled" ? (
        <LoanJourney loan={loan} size="full" hints={journeyHints(loan.myRole, loan.counterpart)} />
      ) : null}

      {loan.note ? (
        <section aria-labelledby="note-heading" className="space-y-2">
          <h2 id="note-heading" className="text-base font-semibold">
            {loan.myRole === "borrower" ? "Your message" : `Message from ${personName(loan.counterpart, "borrower", { capitalize: true })}`}
          </h2>
          <blockquote className="rounded-2xl bg-muted px-4 py-3 whitespace-pre-line break-words text-pretty">“{loan.note}”</blockquote>
        </section>
      ) : null}

      {loan.status === "declined" && loan.declineReason ? (
        <section aria-labelledby="reason-heading" className="space-y-2">
          <h2 id="reason-heading" className="text-base font-semibold">
            Reason given
          </h2>
          <blockquote className="rounded-2xl bg-muted px-4 py-3 break-words">“{loan.declineReason}”</blockquote>
        </section>
      ) : null}

      <Actions loan={loan} status={status} />

      <Retryable>
        <Timeline loan={loan} />
      </Retryable>
    </div>
  );
}

const TONE: Record<Exclude<StatusTone, "success">, { panel: string; chip: string }> = {
  requested: {
    panel: "bg-status-requested text-status-requested-foreground",
    chip: "bg-status-requested-foreground text-status-requested",
  },
  returned: {
    panel: "bg-status-available text-status-available-foreground",
    chip: "bg-status-available-foreground text-status-available",
  },
  ended: { panel: "bg-muted text-foreground", chip: "bg-status-declined-foreground text-status-declined" },
};

function StatusChip({ Icon, className }: { Icon: LucideIcon; className: string }) {
  return (
    <span aria-hidden="true" className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", className)}>
      <Icon className="size-5" strokeWidth={2.25} />
    </span>
  );
}

function StatusPanel({ loan, status }: { loan: LoanDetail; status: Status }) {
  const copy = loanStatusCopy(loan, status, loan.myRole);
  if (!copy) return null;
  if (copy.tone === "success") return <RequestSentNotice counterpart={loan.counterpart} />;
  const Icon = copy.tone === "returned" ? Undo2 : copy.tone === "ended" ? CircleX : loan.myRole === "owner" ? Inbox : Clock;
  const tone = TONE[copy.tone];
  return (
    <section aria-label="Status" className={cn("flex items-start gap-3 rounded-2xl p-4 shadow-xs sm:p-5", tone.panel)}>
      <StatusChip Icon={Icon} className={tone.chip} />
      <div className="min-w-0 space-y-0.5 pt-0.5">
        <p className="text-base leading-6 font-semibold text-balance">{copy.title}</p>
        <p className="text-sm text-pretty">{copy.body}</p>
        {status === "declined" && loan.myRole === "borrower" && !loan.tool.removed ? (
          <Link
            href={`/tools?category=${loan.tool.category}`}
            className="-my-1 inline-flex py-1 text-sm font-medium underline underline-offset-4"
          >
            Browse similar tools
          </Link>
        ) : null}
      </div>
    </section>
  );
}

/** The loan's dates as a From → To pair with the length, so they read apart from the status. */
function DateBlock({ startDate, endDate }: { startDate: string; endDate: string }) {
  const days = loanDays(startDate, endDate);
  const cell = "flex flex-col gap-0.5 px-3 py-2";
  const label = "text-xs font-medium text-muted-foreground";
  const value = "text-sm font-semibold whitespace-nowrap tabular-nums";
  return (
    <dl className="flex w-fit max-w-full flex-wrap items-stretch rounded-2xl bg-card shadow-xs ring-1 ring-border">
      {startDate === endDate ? (
        <div className={cell}>
          <dt className={label}>On</dt>
          <dd className={value}>{formatDay(startDate, true)}</dd>
        </div>
      ) : (
        <>
          <div className={cell}>
            <dt className={label}>From</dt>
            <dd className={value}>{formatDay(startDate, true)}</dd>
          </div>
          <ArrowRight aria-hidden="true" className="size-4 self-center text-muted-foreground" />
          <div className={cell}>
            <dt className={label}>To</dt>
            <dd className={value}>{formatDay(endDate, true)}</dd>
          </div>
        </>
      )}
      <div className={cn(cell, "justify-center border-l border-border")}>
        <dt className="sr-only">Length</dt>
        <dd className="text-sm font-medium whitespace-nowrap tabular-nums">{plural(days, "day")}</dd>
      </div>
    </dl>
  );
}

const DUE_PANEL = {
  normal: "bg-card",
  soon: "bg-status-requested text-status-requested-foreground",
  today: "bg-status-requested text-status-requested-foreground",
  overdue: "bg-status-overdue text-status-overdue-foreground",
} as const;

function DueCard({ loan, status }: { loan: LoanDetail; status: Status }) {
  const countdown = loanCountdown(loan, status);
  if (!countdown) return null;
  const today = todayUtc();
  const total = loanDays(loan.startDate, loan.endDate);
  const day = Math.min(total, Math.max(1, daysBetween(loan.startDate, today) + 1));
  const body = dueCardBody(loan, status, loan.myRole);
  const returning = loan.myRole === "owner" && countdown.kind === "due";
  const { Icon, className: chip } = COUNTDOWN_TONE[countdown.tone];
  const quiet = countdown.tone === "normal" ? "text-muted-foreground" : undefined;

  return (
    <section
      aria-label={countdown.kind === "start" ? "Start date" : "Due date"}
      className={cn("space-y-4 rounded-2xl p-5 shadow-sm sm:p-6", DUE_PANEL[countdown.tone])}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-baseline gap-2">
            {countdown.days === 0 ? (
              <span className="font-display text-5xl leading-none font-[650] tracking-[-0.02em]">Today</span>
            ) : (
              <>
                <span className="font-display text-6xl leading-none font-[650] tracking-[-0.03em] tabular-nums">{countdown.days}</span>
                <span className="text-lg font-semibold">{countdown.unit}</span>
              </>
            )}
          </p>
          <p className={cn("mt-2 text-base font-medium tabular-nums", quiet)}>{countdown.dateLine}</p>
        </div>
        <StatusChip Icon={Icon} className={chip} />
      </div>
      {countdown.kind === "due" ? (
        <div className="space-y-1.5">
          <Progress value={(day / total) * 100} aria-label={`Day ${day} of ${total}`} />
          <p className={cn("text-xs tabular-nums", quiet)}>
            Day {day} of {total}
          </p>
        </div>
      ) : null}
      {body ? <p className="text-sm text-pretty">{body}</p> : null}
      {returning ? <MarkReturnedButton loan={loan} className="w-full sm:w-auto" /> : null}
    </section>
  );
}

function Actions({ loan, status }: { loan: LoanDetail; status: Status }) {
  const owner = loan.myRole === "owner";
  const deciding = owner && loan.status === "requested";
  const primary = (where: "inline" | "bar") => {
    const grow = where === "bar" ? "flex-1" : undefined;
    if (deciding) {
      return (
        <>
          <ApproveButton loan={loan} className={grow} />
          <DeclineButton loan={loan} className={grow} />
        </>
      );
    }
    return null;
  };

  const secondary =
    owner && status === "approved" ? (
      <CancelBookingButton loan={loan} variant="outline" className="w-full sm:w-auto" />
    ) : loan.myRole === "borrower" && (loan.status === "requested" || status === "approved") ? (
      <CancelRequestButton loan={loan} variant="outline" className="w-full sm:w-auto" />
    ) : null;

  if (!deciding && !secondary) return null;
  return (
    <div className="space-y-3">
      {deciding && loan.conflict ? (
        <p className="text-sm font-medium text-warning">
          You can’t approve this yet: these dates clash with an approved booking, or the tool is still out on an overdue loan.
        </p>
      ) : null}
      {deciding ? (
        <>
          <div className="hidden gap-2 md:flex">{primary("inline")}</div>
          <StickyActionBar className={deciding && loan.conflict ? "[&>div]:flex-wrap" : undefined}>
            {deciding && loan.conflict ? (
              <p className="w-full text-xs font-medium text-warning">Clashes with a booking or an overdue loan.</p>
            ) : null}
            {primary("bar")}
          </StickyActionBar>
        </>
      ) : null}
      {secondary ? <div className="flex">{secondary}</div> : null}
    </div>
  );
}

const CHIP = "inline-flex h-5 items-center rounded-full px-2 font-semibold shadow-xs ring-2 ring-card";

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
      return "The request closed because the start date passed";
    default:
      return "The request was cancelled";
  }
}

function lifecycle(loan: LoanDetail): TimelineEntry[] {
  const owner = loan.myRole === "owner" ? "You" : personName(loan.counterpart, "lender", { capitalize: true });
  const borrower =
    loan.myRole === "borrower"
      ? "You"
      : loan.myRole === "owner"
        ? personName(loan.counterpart, "borrower", { capitalize: true })
        : "The borrower";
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
    const to = loan.myRole === "borrower" ? "you" : loan.myRole === "owner" ? personName(loan.counterpart, "borrower") : "the borrower";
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
                      <span className={cn(CHIP, "bg-secondary text-secondary-foreground")}>Automated</span>
                      <span
                        className={cn(
                          CHIP,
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
          Nothing sent yet. Messages and reminders about this loan will show here.
        </p>
      ) : null}
    </section>
  );
}

export function LoanDetailSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-8" aria-busy="true" aria-label="Loading loan">
      <Skeleton className="h-10 w-32 rounded-full" />
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
        <Skeleton className="aspect-[3/2] w-full shrink-0 rounded-3xl sm:aspect-[4/3] sm:w-[280px]" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-6 w-48 rounded-full" />
          <div className="flex items-center gap-2">
            <Skeleton className="size-7 rounded-full" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
      </div>
      <Skeleton className="h-5 w-80 max-w-full rounded-full" />
      <Skeleton className="h-24 rounded-2xl" />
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
