"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { RelativeTime } from "@/components/app/relative-time";
import { AdminSectionHeader, OVERDUE_RUN_LATE_MS, type AdminOverview } from "@/components/screens/admin/common";
import type { IntegrationHealth } from "@/lib/convex-api";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

type Tone = "ok" | "warn" | "neutral";

function Note({ tone, children }: { tone: Tone; children: ReactNode }) {
  const Icon = tone === "warn" ? TriangleAlert : tone === "ok" ? CircleCheck : null;
  return (
    <p
      className={cn(
        "flex items-start gap-1.5 text-xs text-pretty",
        tone === "warn" ? "font-medium text-warning" : "text-muted-foreground",
      )}
    >
      {Icon ? (
        <Icon
          aria-hidden="true"
          className={cn("mt-px size-3.5 shrink-0", tone === "ok" && "text-status-available-foreground")}
        />
      ) : null}
      <span>{children}</span>
    </p>
  );
}

function Tile({ label, value, note }: { label: string; value: ReactNode; note: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-card p-4 shadow-sm">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="order-first text-3xl leading-9 font-semibold tabular-nums">{value}</dd>
      <dd>{note}</dd>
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
  const { onLoanNow, bookedAhead, pendingRequests, staleRequests, deliveries24h } = overview;
  const lastRun = health.lastOverdueFetchAt;
  const runLate = lastRun === null || now - lastRun > OVERDUE_RUN_LATE_MS;

  return (
    <section aria-labelledby="health-heading" className="space-y-4">
      <AdminSectionHeader
        id="health-heading"
        title="Health at a Glance"
        purpose="How LendLoop is running right now. Nothing to do here unless a tile turns orange."
      />
      <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Tile
          label="Tools out on loan"
          value={capped(onLoanNow.count, onLoanNow.more)}
          note={
            <Note tone="neutral">
              {bookedAhead > 0 ? `${plural(bookedAhead, "more loan")} booked to start later` : "No loans booked ahead"}
            </Note>
          }
        />
        <Tile
          label="Requests awaiting an answer"
          value={capped(pendingRequests.count, pendingRequests.more)}
          note={
            staleRequests.count > 0 ? (
              <Note tone="warn">{plural(staleRequests.count, "has", "have")} waited over {plural(overview.staleAfterDays, "day")}</Note>
            ) : (
              <Note tone="ok">All answered within {plural(overview.staleAfterDays, "day")}</Note>
            )
          }
        />
        <Tile
          label="Notifications sent, last 24 hours"
          value={deliveries24h.sent}
          note={
            deliveries24h.failed > 0 ? (
              <Note tone="warn">{deliveries24h.failed} failed in the same period</Note>
            ) : (
              <Note tone="ok">None failed</Note>
            )
          }
        />
        <Tile
          label="Last overdue reminder run"
          value={lastRun === null ? "Never" : <RelativeTime ms={lastRun} className="decoration-transparent" />}
          note={
            runLate ? (
              <Note tone="warn">Late. It should run every day.</Note>
            ) : (
              <Note tone="ok">On schedule. Runs daily in n8n.</Note>
            )
          }
        />
      </dl>
    </section>
  );
}
