"use client";

import { AlarmClock, ArrowRight, CircleCheck, Eye } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { RelativeTime } from "@/components/app/relative-time";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  AdminSectionHeader,
  CountPill,
  eventLabel,
  OVERDUE_RUN_LATE_MS,
  type AdminOverview,
  type OutboxRow,
} from "@/components/screens/admin/common";
import type { IntegrationHealth } from "@/lib/convex-api";
import { formatDay, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

const DAY_MS = 24 * 60 * 60 * 1000;

export type RecordsTarget = { tab: "loans" | "listings" | "lenders" | "integration"; status?: string };

export type AttentionActions = {
  retryAll: ReactNode;
  retry: (row: OutboxRow) => ReactNode;
  resend: (row: OutboxRow) => ReactNode;
};

type Severity = "urgent" | "review";

type Item = {
  key: string;
  severity: Severity;
  count: number;
  countLabel?: string;
  srCount?: string;
  title: string;
  explanation: ReactNode;
  rows?: ReactNode[];
  more?: number;
  action: ReactNode;
};

const SEVERITY: Record<Severity, { label: string; icon: typeof AlarmClock; tile: string }> = {
  urgent: { label: "Act now", icon: AlarmClock, tile: "bg-status-overdue text-status-overdue-foreground" },
  review: { label: "Review", icon: Eye, tile: "bg-status-requested text-status-requested-foreground" },
};

function SeveritySticker({ severity }: { severity: Severity }) {
  const meta = SEVERITY[severity];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap shadow-xs ring-2 ring-card",
        meta.tile,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {meta.label}
    </span>
  );
}

function OpenRecords({
  target,
  onOpen,
  children,
}: {
  target: RecordsTarget;
  onOpen: (target: RecordsTarget) => void;
  children: ReactNode;
}) {
  return (
    <Button
      variant="outline"
      className="h-9 rounded-full px-3 text-sm shadow-xs active:scale-[0.96]"
      onClick={() => onOpen(target)}
    >
      {children}
      <ArrowRight aria-hidden="true" />
    </Button>
  );
}

function PreviewRow({ title, meta, aside }: { title: ReactNode; meta: ReactNode; aside?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5">
      <div className="min-w-0 flex-1 basis-48">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground tabular-nums text-pretty">{meta}</p>
      </div>
      {aside ? <div className="flex shrink-0 items-center gap-2">{aside}</div> : null}
    </li>
  );
}

function LoanLink({ id, children }: { id: string; children: ReactNode }) {
  return (
    <Link href={`/loans/${id}`} className="text-link underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

function OutboxPreview({ row, action }: { row: OutboxRow; action: ReactNode }) {
  return (
    <PreviewRow
      title={eventLabel(row.eventType)}
      meta={
        <>
          {plural(row.attempts, "attempt")} · last try <RelativeTime ms={row.updatedAt} /> ·{" "}
          <LoanLink id={row.loanId}>View loan</LoanLink>
        </>
      }
      aside={action}
    />
  );
}

export function buildAttentionItems({
  overview,
  health,
  now,
  actions,
  onOpen,
}: {
  overview: AdminOverview;
  health: IntegrationHealth;
  now: number;
  actions: AttentionActions;
  onOpen: (target: RecordsTarget) => void;
}): Item[] {
  const items: Item[] = [];
  const { overdue, staleRequests, removedListings } = overview;

  if (overdue.count > 0) {
    items.push({
      key: "overdue",
      severity: "urgent",
      count: overdue.count,
      countLabel: overdue.more ? `${overdue.count}+` : undefined,
      title: "Overdue loans",
      explanation:
        "These tools should be back with their lenders by now. Borrowers get daily reminders; step in if one isn’t responding.",
      rows: overdue.preview.map((loan) => (
        <PreviewRow
          key={loan.id}
          title={<LoanLink id={loan.id}>{loan.toolName}</LoanLink>}
          meta={`${loan.borrower.firstName} borrowed from ${loan.owner.firstName} · due ${formatDay(loan.endDate)}`}
          aside={<StatusBadge status="overdue" label={`Overdue · ${plural(loan.daysOverdue, "day")}`} />}
        />
      )),
      more: overdue.count - overdue.preview.length,
      action: (
        <OpenRecords target={{ tab: "loans", status: "overdue" }} onOpen={onOpen}>
          See all overdue
        </OpenRecords>
      ),
    });
  }

  const dead = health.outbox.dead;
  if (dead > 0) {
    items.push({
      key: "dead",
      severity: "urgent",
      count: dead,
      title: "Notifications never sent",
      explanation:
        "n8n didn’t accept these after every retry, so the neighbours involved weren’t told. Retry once n8n is reachable again.",
      rows: health.dead.slice(0, 3).map((row) => <OutboxPreview key={row.id} row={row} action={actions.retry(row)} />),
      more: dead - Math.min(health.dead.length, 3),
      action: actions.retryAll,
    });
  }

  const lastRun = health.lastOverdueFetchAt;
  if (lastRun === null || now - lastRun > OVERDUE_RUN_LATE_MS) {
    items.push({
      key: "overdue-run",
      severity: "urgent",
      count: 1,
      countLabel: "!",
      srCount: "",
      title: "Overdue reminders may have stopped",
      explanation: (
        <>
          The n8n reminder workflow should check in every day. It last checked in{" "}
          {lastRun === null ? "never" : <RelativeTime ms={lastRun} />}, so late borrowers may not be getting reminders. Check
          that n8n is up and the workflow is published.
        </>
      ),
      action: (
        <OpenRecords target={{ tab: "integration" }} onOpen={onOpen}>
          Open notification log
        </OpenRecords>
      ),
    });
  }

  if (health.unconfirmed.length > 0) {
    items.push({
      key: "unconfirmed",
      severity: "review",
      count: health.outbox.unconfirmed,
      title: "Unconfirmed Discord posts",
      explanation:
        "n8n accepted these but never confirmed the Discord post. Resend only if the neighbours say they didn’t get it, since it may post twice.",
      rows: health.unconfirmed.slice(0, 3).map((row) => (
        <OutboxPreview key={row.id} row={row} action={actions.resend(row)} />
      )),
      more: health.outbox.unconfirmed - Math.min(health.unconfirmed.length, 3),
      action: (
        <OpenRecords target={{ tab: "integration" }} onOpen={onOpen}>
          Open notification log
        </OpenRecords>
      ),
    });
  }

  const recentErrors = health.failures.filter(
    (f) => f.occurredAt >= now - DAY_MS && (f.kind === "workflow_error" || f.kind === "reminder" || f.kind === "notification"),
  );
  if (recentErrors.length > 0) {
    items.push({
      key: "workflow-errors",
      severity: "review",
      count: recentErrors.length,
      title: "Automation errors in the last 24 hours",
      explanation: "n8n reported problems running a workflow. The notification log has the details for each one.",
      action: (
        <OpenRecords target={{ tab: "integration" }} onOpen={onOpen}>
          Open notification log
        </OpenRecords>
      ),
    });
  }

  if (staleRequests.count > 0) {
    items.push({
      key: "stale",
      severity: "review",
      count: staleRequests.count,
      title: `Requests waiting over ${plural(overview.staleAfterDays, "day")}`,
      explanation:
        "The lender hasn’t answered yet. Unanswered requests expire on their start date, so a nudge to the lender may help.",
      rows: staleRequests.preview.map((loan) => (
        <PreviewRow
          key={loan.id}
          title={<LoanLink id={loan.id}>{loan.toolName}</LoanLink>}
          meta={
            <>
              {loan.borrower.firstName} asked {loan.owner.firstName} for {formatDay(loan.startDate)} · sent{" "}
              <RelativeTime ms={loan.requestedAt} />
            </>
          }
          aside={<StatusBadge status="requested" label="Waiting" />}
        />
      )),
      more: staleRequests.count - staleRequests.preview.length,
      action: (
        <OpenRecords target={{ tab: "loans", status: "requested" }} onOpen={onOpen}>
          See pending requests
        </OpenRecords>
      ),
    });
  }

  const stillOut = removedListings.preview.filter((r) => r.loanStillOutId !== null);
  if (removedListings.stillOut > 0) {
    items.push({
      key: "removed-out",
      severity: "review",
      count: removedListings.stillOut,
      title: "Removed listings still lent out",
      explanation:
        "These listings were taken down this week, but a borrower still has the tool. The loan stays open until it’s returned.",
      rows: stillOut.map((r) => (
        <PreviewRow
          key={r.id}
          title={r.name}
          meta={
            <>
              {r.owner.firstName}’s listing · removed <RelativeTime ms={r.removedAt} /> ·{" "}
              <LoanLink id={r.loanStillOutId!}>View loan</LoanLink>
            </>
          }
          aside={<StatusBadge status="on_loan" label="Still out" />}
        />
      )),
      action: null,
    });
  }

  return items;
}

function AttentionCard({ item }: { item: Item }) {
  const meta = SEVERITY[item.severity];
  return (
    <li className="rounded-2xl bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-4">
        <div
          aria-hidden="true"
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-[14px] text-xl font-semibold tabular-nums",
            meta.tile,
          )}
        >
          {item.countLabel ?? item.count}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base leading-6 font-semibold text-balance">
              <span className="sr-only">{item.srCount ?? `${item.countLabel ?? item.count}: `}</span>
              {item.title}
            </h3>
            <SeveritySticker severity={item.severity} />
          </div>
          <p className="max-w-[65ch] text-sm text-muted-foreground text-pretty">{item.explanation}</p>
        </div>
        <div className="hidden shrink-0 sm:block">{item.action}</div>
      </div>
      {item.rows && item.rows.length > 0 ? (
        <ul className="mt-4 divide-y divide-border rounded-xl bg-muted/70 sm:ml-16">
          {item.rows}
          {item.more && item.more > 0 ? (
            <li className="px-3 py-2 text-xs text-muted-foreground tabular-nums">And {item.more} more</li>
          ) : null}
        </ul>
      ) : null}
      <div className="mt-4 sm:hidden">{item.action}</div>
    </li>
  );
}

function AllClear() {
  return (
    <div className="flex items-start gap-4 rounded-2xl bg-card p-4 shadow-sm sm:p-5">
      <div
        aria-hidden="true"
        className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-status-available text-status-available-foreground"
      >
        <CircleCheck className="size-6" />
      </div>
      <div className="min-w-0 space-y-1">
        <h3 className="text-base leading-6 font-semibold">All clear. Nothing needs you right now.</h3>
        <p className="max-w-[65ch] text-sm text-muted-foreground text-pretty">
          No overdue loans, failed or unconfirmed notifications, slow requests or late reminder runs. This updates live, so
          anything new will appear here.
        </p>
      </div>
    </div>
  );
}

function RecentlyRemoved({ overview }: { overview: AdminOverview }) {
  const others = overview.removedListings.preview.filter((r) => r.loanStillOutId === null);
  if (others.length === 0) return null;
  return (
    <div className="rounded-2xl border border-dashed border-border px-4 py-3 text-sm">
      <p className="font-medium">For your awareness: listings removed this week</p>
      <ul className="mt-1 space-y-0.5 text-muted-foreground">
        {others.map((r) => (
          <li key={r.id} className="text-pretty">
            {r.name} by {r.owner.firstName}, {r.removalReason === "admin_removed" ? "removed by an admin" : "deleted by its owner"}{" "}
            <RelativeTime ms={r.removedAt} />
            {r.removalNote ? ` · ${r.removalNote}` : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AttentionSection({
  overview,
  health,
  now,
  actions,
  onOpen,
}: {
  overview: AdminOverview;
  health: IntegrationHealth;
  now: number;
  actions: AttentionActions;
  onOpen: (target: RecordsTarget) => void;
}) {
  const items = buildAttentionItems({ overview, health, now, actions, onOpen }).sort(
    (a, b) => (a.severity === b.severity ? 0 : a.severity === "urgent" ? -1 : 1),
  );
  const urgent = items.filter((i) => i.severity === "urgent").length;
  return (
    <section aria-labelledby="attention-heading" data-tour="admin-attention" className="space-y-4 rounded-4xl bg-secondary p-4 sm:p-6">
      <AdminSectionHeader
        id="attention-heading"
        title="Needs your attention"
        count={
          items.length === 0 ? (
            <StatusBadge status="available" label="All clear" />
          ) : (
            <CountPill className="bg-card">
              {plural(items.length, "item")}
              {urgent > 0 ? ` · ${urgent} urgent` : ""}
            </CountPill>
          )
        }
        purpose="Things that won’t sort themselves out, most urgent first. Each one has its fix right here."
      />
      {items.length === 0 ? (
        <AllClear />
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <AttentionCard key={item.key} item={item} />
          ))}
        </ul>
      )}
      <RecentlyRemoved overview={overview} />
    </section>
  );
}
