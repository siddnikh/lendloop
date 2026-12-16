"use client";

import { AlarmClock, CircleCheck, Eye, Inbox, PackageOpen, Send, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { RelativeTime } from "@/components/app/relative-time";
import { AdminSectionHeader, OVERDUE_RUN_LATE_MS, type AdminOverview } from "@/components/screens/admin/common";
import type { IntegrationHealth } from "@/lib/convex-api";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

export type HealthTone = "ok" | "look" | "problem";

export const HEALTH_TONES: Record<HealthTone, { label: string; icon: LucideIcon; tile: string; pill: string; iconTile: string }> = {
  ok: {
    label: "All good",
    icon: CircleCheck,
    tile: "bg-card",
    pill: "bg-status-available text-status-available-foreground",
    iconTile: "bg-muted text-muted-foreground",
  },
  look: {
    label: "Needs a look",
    icon: Eye,
    tile: "bg-status-requested text-status-requested-foreground ring-1 ring-status-requested-foreground/25",
    pill: "bg-card text-status-requested-foreground",
    iconTile: "bg-card text-status-requested-foreground",
  },
  problem: {
    label: "Problem",
    icon: TriangleAlert,
    tile: "bg-status-overdue text-status-overdue-foreground ring-2 ring-warning/60",
    pill: "bg-card text-warning",
    iconTile: "bg-card text-warning",
  },
};

export function HealthPill({ tone }: { tone: HealthTone }) {
  const meta = HEALTH_TONES[tone];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap shadow-xs",
        meta.pill,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {meta.label}
    </span>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
  context,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  context: ReactNode;
  tone: HealthTone;
}) {
  const meta = HEALTH_TONES[tone];
  const calm = tone === "ok";
  return (
    <div className={cn("flex flex-col gap-3 rounded-2xl p-4 shadow-sm", meta.tile)}>
      <div className="flex items-center justify-between gap-2">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", meta.iconTile)}>
          <Icon aria-hidden="true" className="size-4.5" />
        </span>
        <HealthPill tone={tone} />
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className={cn("text-sm font-medium", calm && "text-muted-foreground")}>{label}</dt>
        <dd className="order-first text-4xl leading-10 font-semibold tracking-tight tabular-nums">{value}</dd>
      </div>
      <dd className={cn("text-xs text-pretty", calm ? "text-muted-foreground" : "font-medium")}>{context}</dd>
    </div>
  );
}

function capped(count: number, more: boolean) {
  return more ? `${count}+` : String(count);
}

export function HealthSection({
  overview,
  health,
  now,
}: {
  overview: AdminOverview;
  health: IntegrationHealth;
  now: number;
}) {
  const { onLoanNow, overdue, bookedAhead, pendingRequests, staleRequests, deliveries24h } = overview;
  const lastRun = health.lastOverdueFetchAt;
  const runLate = lastRun === null || now - lastRun > OVERDUE_RUN_LATE_MS;
  const overdueCount = capped(overdue.count, overdue.more);

  return (
    <section aria-labelledby="health-heading" data-tour="admin-health" className="space-y-4">
      <AdminSectionHeader
        id="health-heading"
        title="Health at a glance"
        purpose="How LendLoop is running right now. Each tile says All good, Needs a look or Problem, so you only stop at the ones that aren’t all good."
      />
      <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Tile
          icon={PackageOpen}
          label="Tools out on loan"
          value={capped(onLoanNow.count, onLoanNow.more)}
          tone={overdue.count > 0 ? "look" : "ok"}
          context={
            overdue.count > 0
              ? `${overdueCount} of them overdue. LendLoop sends the borrower a daily reminder.`
              : bookedAhead > 0
                ? `None overdue. ${plural(bookedAhead, "more loan")} booked to start later.`
                : "None overdue. No loans booked ahead."
          }
        />
        <Tile
          icon={Inbox}
          label="Requests awaiting an answer"
          value={capped(pendingRequests.count, pendingRequests.more)}
          tone={staleRequests.count > 0 ? "look" : "ok"}
          context={
            staleRequests.count > 0
              ? `${plural(staleRequests.count, "has", "have")} waited over ${plural(overview.staleAfterDays, "day")}. A nudge to the lender may help.`
              : `All waiting under ${plural(overview.staleAfterDays, "day")}.`
          }
        />
        <Tile
          icon={Send}
          label="Notifications sent, last 24 hours"
          value={deliveries24h.sent}
          tone={deliveries24h.failed > 0 ? "problem" : "ok"}
          context={
            deliveries24h.failed > 0
              ? `${deliveries24h.failed} failed in the same period. Retry them in Needs your attention.`
              : "None failed."
          }
        />
        <Tile
          icon={AlarmClock}
          label="Last overdue reminder run"
          value={lastRun === null ? "Never" : <RelativeTime ms={lastRun} className="decoration-transparent" />}
          tone={runLate ? "problem" : "ok"}
          context={runLate ? "Late. It should run every day in n8n; check the workflow there." : "On schedule. Runs daily in n8n."}
        />
      </dl>
    </section>
  );
}
