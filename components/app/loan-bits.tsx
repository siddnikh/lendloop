"use client";

import { RelativeTime } from "@/components/app/relative-time";
import { StatusBadge } from "@/components/app/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { ActivityItem, LoanView } from "@/lib/convex-api";
import { formatDay, formatRange, loanDays, plural } from "@/lib/format";
import { daysOverdue, loanDisplayStatus } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function LoanStatusBadge({ loan, className }: { loan: Pick<LoanView, "status" | "startDate" | "endDate" | "isOverdue">; className?: string }) {
  const status = loanDisplayStatus(loan);
  let label: string | undefined;
  if (status === "approved") label = `Approved · Starts ${formatDay(loan.startDate)}`;
  if (status === "overdue") label = `Overdue · ${plural(daysOverdue(loan.endDate), "day")}`;
  return <StatusBadge status={status} label={label} className={className} />;
}

export function LoanDates({ loan, withWeekday = false, className }: { loan: Pick<LoanView, "startDate" | "endDate">; withWeekday?: boolean; className?: string }) {
  return (
    <span className={cn("tabular-nums", className)}>
      {formatRange(loan.startDate, loan.endDate, withWeekday)} · {plural(loanDays(loan.startDate, loan.endDate), "day")}
    </span>
  );
}

export function activityLabel(item: ActivityItem): { text: string; failed: boolean } {
  const failed = item.status === "failed";
  if (item.kind === "reminder") return { text: failed ? "Reminder failed" : "Reminder sent", failed };
  if (item.kind === "delivery_failure") return { text: "Couldn’t deliver a notification", failed: true };
  return { text: failed ? "Notification failed" : "Notification sent", failed };
}

export function LastActivity({ item, className }: { item: ActivityItem | null; className?: string }) {
  if (!item) return null;
  const { text, failed } = activityLabel(item);
  return (
    <span className={cn("text-xs", failed ? "text-warning" : "text-muted-foreground", className)}>
      {text} <RelativeTime ms={item.occurredAt} />
    </span>
  );
}

export function LoanRowSkeleton() {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-card p-4 shadow-sm" aria-hidden="true">
      <Skeleton className="size-12 shrink-0 rounded-[14px]" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-5 w-2/5" />
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
    </div>
  );
}
