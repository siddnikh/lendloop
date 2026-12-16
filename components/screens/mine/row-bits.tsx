import { AlarmClock, CalendarDays, Hourglass, type LucideIcon, Sun } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { InlineSvg } from "@/components/brand/inline-svg";
import { stateIcons } from "@/components/brand/svg-assets";
import { activityLabel } from "@/components/app/loan-bits";
import { Skeleton } from "@/components/ui/skeleton";
import type { Countdown, CountdownTone } from "@/components/screens/mine/loan-copy";
import type { ActivityItem } from "@/lib/convex-api";
import { formatRelative, formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";

export const ROW_CARD = "relative rounded-2xl bg-card p-4 shadow-sm transition-shadow duration-200 hover:shadow-md sm:p-5";

/**
 * The row's one link. Its ::after covers the card (and draws the card's focus ring), so everything
 * else focusable must be a later `relative z-10` sibling. The radius matches ROW_CARD's rounded-2xl.
 */
export function RowLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      data-row-link
      className={cn(
        "outline-none after:absolute after:inset-0 after:rounded-2xl after:content-[''] hover:underline hover:underline-offset-4 focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring",
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** Non-interactive Trusted lender mark, safe inside a row link (TrustedBadge is a focusable tooltip). */
export function TrustedMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium text-link", className)}>
      <InlineSvg strokeIcon asset={stateIcons["trusted-lender"]} className="size-3.5" />
      Trusted
      <span className="sr-only"> Lender</span>
    </span>
  );
}

/** RelativeTime without the focusable tooltip: inside a row card it would sit between the row link and the actions. */
export function PlainTime({ ms, className }: { ms: number; className?: string }) {
  return (
    <time dateTime={new Date(ms).toISOString()} title={formatTimestamp(ms)} className={cn("tabular-nums", className)}>
      {formatRelative(ms)}
    </time>
  );
}

export function RowLastActivity({ item, className }: { item: ActivityItem | null; className?: string }) {
  if (!item) return null;
  const { text, failed } = activityLabel(item);
  return (
    <span className={cn("block text-xs", failed ? "text-warning" : "text-muted-foreground", className)}>
      {text} <PlainTime ms={item.occurredAt} />
    </span>
  );
}

export const COUNTDOWN_TONE: Record<CountdownTone, { className: string; Icon: LucideIcon }> = {
  normal: { className: "bg-muted text-foreground", Icon: CalendarDays },
  soon: { className: "bg-status-requested text-status-requested-foreground", Icon: Hourglass },
  today: { className: "bg-primary text-primary-foreground", Icon: Sun },
  overdue: { className: "bg-status-overdue text-status-overdue-foreground", Icon: AlarmClock },
};

/** Days left (or to go) as a chip whose icon, wording and colour all shift together as the date nears. */
export function CountdownChip({ countdown, className }: { countdown: Countdown; className?: string }) {
  const { className: tone, Icon } = COUNTDOWN_TONE[countdown.tone];
  const numeric = countdown.tone === "overdue" || countdown.days >= 2;
  return (
    <span
      className={cn(
        "inline-flex h-8 w-fit shrink-0 items-center gap-1.5 rounded-full pr-3 pl-2.5 text-sm font-medium whitespace-nowrap tabular-nums",
        tone,
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.25} />
      {numeric ? (
        <span>
          <span className="text-base font-bold">{countdown.days}</span> {countdown.unit}
        </span>
      ) : (
        <span className="font-semibold">{countdown.label}</span>
      )}
    </span>
  );
}

export function RowActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative z-10 mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end", className)}>{children}</div>
  );
}

export function LoanCardSkeleton({ journey = true, actions = true }: { journey?: boolean; actions?: boolean }) {
  return (
    <div className="rounded-2xl bg-card p-4 shadow-sm sm:p-5" aria-hidden="true">
      <div className="flex gap-3 sm:gap-4">
        <Skeleton className="size-16 shrink-0 rounded-2xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-6 w-2/5" />
          <Skeleton className="h-6 w-48 max-w-full rounded-full" />
          <Skeleton className="h-5 w-32" />
        </div>
      </div>
      {journey ? <Skeleton className="mt-4 h-5 w-64 max-w-full rounded-full" /> : null}
      {actions ? (
        <div className="mt-4 flex justify-end">
          <Skeleton className="h-10 w-full rounded-full sm:w-32" />
        </div>
      ) : null}
    </div>
  );
}

export function LoanListSkeleton({ count, label }: { count: number; label: string }) {
  return (
    <div className="space-y-3" role="status" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <LoanCardSkeleton key={i} />
      ))}
    </div>
  );
}
