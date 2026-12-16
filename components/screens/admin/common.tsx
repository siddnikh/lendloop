"use client";

import type { FunctionReturnType } from "convex/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ActionButton } from "@/components/app/action-button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type IntegrationHealth } from "@/lib/convex-api";
import { useAppMutation } from "@/lib/convex-hooks";
import { errorInfo } from "@/lib/errors";
import { cn } from "@/lib/utils";

export type AdminOverview = FunctionReturnType<typeof api.admin.overview>;
export type OutboxRow = IntegrationHealth["dead"][number];

// Mirrors MISSED_RUN_AFTER_MS on the server: the n8n overdue run is daily, with two hours' grace.
export const OVERDUE_RUN_LATE_MS = 26 * 60 * 60 * 1000;

const EVENT_LABELS: Record<OutboxRow["eventType"], string> = {
  "loan.requested": "New request",
  "loan.approved": "Request approved",
  "loan.declined": "Request declined",
  "loan.cancelled": "Request cancelled",
  "loan.returned": "Tool returned",
  "tool.available": "Watched tool free again",
};

export function eventLabel(eventType: OutboxRow["eventType"]) {
  return EVENT_LABELS[eventType];
}

export function AdminFooterNote() {
  return <p className="mt-6 text-xs text-muted-foreground">Admin actions are logged with your name and time.</p>;
}

export function AdminSectionHeader({
  id,
  title,
  count,
  purpose,
  action,
  className,
}: {
  id: string;
  title: string;
  count?: ReactNode;
  purpose: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={id} className="text-xl leading-7 font-semibold text-balance">
            {title}
          </h2>
          {count}
        </div>
        <p className="max-w-[65ch] text-sm text-muted-foreground text-pretty">{purpose}</p>
      </div>
      {action}
    </div>
  );
}

export function CountPill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full bg-secondary px-2.5 text-xs font-semibold text-secondary-foreground tabular-nums",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function RetryButton({
  outboxId,
  label,
  pendingLabel,
  size,
}: {
  outboxId: OutboxRow["id"];
  label: string;
  pendingLabel: string;
  size?: "sm" | "default";
}) {
  const { run, pending } = useAppMutation(api.admin.retryOutbox, {
    success: "Delivery queued again",
    failure: "Couldn’t queue the delivery again.",
  });
  return (
    <ActionButton
      size={size}
      variant="outline"
      pending={pending}
      pendingLabel={pendingLabel}
      onClick={() => void run({ outboxId })}
    >
      {label}
    </ActionButton>
  );
}

export function RetryAllButton({ variant = "outline", size = "sm" }: { variant?: "default" | "outline"; size?: "sm" | "default" }) {
  const { run, pending } = useAppMutation(api.admin.retryAllDead, {
    success: (r) =>
      r.remaining ? `${r.retried} deliveries queued. Press again for the rest.` : `${r.retried} deliveries queued again`,
    failure: "Couldn’t retry the failed deliveries.",
  });
  return (
    <ActionButton size={size} variant={variant} pending={pending} pendingLabel="Retrying…" onClick={() => void run({})}>
      Retry All Failed
    </ActionButton>
  );
}

export function RowsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-sm">
          <Skeleton className="size-12 shrink-0 rounded-[14px]" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-4 w-3/5" />
          </div>
          <Skeleton className="hidden h-6 w-24 rounded-full md:block" />
        </div>
      ))}
    </div>
  );
}

export function failIfForbidden(error: unknown) {
  if (errorInfo(error, "").code === "FORBIDDEN") notFound();
}
