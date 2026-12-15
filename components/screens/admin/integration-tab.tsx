"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionButton } from "@/components/app/action-button";
import { RelativeTime } from "@/components/app/relative-time";
import { ErrorState } from "@/components/app/states";
import { AdminFooterNote, failIfForbidden, RowsSkeleton } from "@/components/screens/admin/common";
import { api, type IntegrationHealth } from "@/lib/convex-api";
import { useAppMutation, useAppQuery } from "@/lib/convex-hooks";
import { cn } from "@/lib/utils";

const STALE_MS = 26 * 60 * 60 * 1000;

type OutboxRow = IntegrationHealth["dead"][number];

function RetryButton({ outboxId, label, pendingLabel }: { outboxId: OutboxRow["id"]; label: string; pendingLabel: string }) {
  const { run, pending } = useAppMutation(api.admin.retryOutbox, {
    success: "Delivery queued again",
    failure: "Couldn’t queue the delivery again.",
  });
  return (
    <ActionButton variant="outline" pending={pending} pendingLabel={pendingLabel} onClick={() => void run({ outboxId })}>
      {label}
    </ActionButton>
  );
}

function RetryAllButton() {
  const { run, pending } = useAppMutation(api.admin.retryAllDead, {
    success: (r) =>
      r.remaining ? `${r.retried} deliveries queued. Press again for the rest.` : `${r.retried} deliveries queued again`,
    failure: "Couldn’t retry the failed deliveries.",
  });
  return (
    <ActionButton size="sm" variant="outline" pending={pending} pendingLabel="Retrying…" onClick={() => void run({})}>
      Retry All Failed
    </ActionButton>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg leading-7 font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function OutboxList({ rows, action }: { rows: OutboxRow[]; action: (row: OutboxRow) => React.ReactNode }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Nothing to review</p>;
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-card p-4 shadow-sm">
          <div className="min-w-0 flex-1 basis-60 space-y-1">
            <p className="text-sm font-medium break-words">{row.eventType}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {row.attempts} attempts · HTTP {row.lastHttpStatus ?? "none"} · <RelativeTime ms={row.updatedAt} />
            </p>
            {row.lastError ? <p className="font-mono text-xs break-words text-muted-foreground">{row.lastError}</p> : null}
            <Link href={`/loans/${row.loanId}`} className="inline-block text-xs text-link hover:underline">
              View Loan
            </Link>
          </div>
          {action(row)}
        </li>
      ))}
    </ul>
  );
}

function Health({ health }: { health: IntegrationHealth }) {
  const [now] = useState(() => Date.now());
  const last = health.lastOverdueFetchAt;
  const stale = last === null || now - last > STALE_MS;
  const counts = [
    { label: "Pending", value: health.outbox.pending },
    { label: "Delivering", value: health.outbox.delivering },
    { label: "Delivered", value: health.outbox.delivered },
    { label: "Unconfirmed", value: health.outbox.unconfirmed, alert: true },
    { label: "Failed", value: health.outbox.dead, alert: true },
  ];

  return (
    <div className="space-y-8">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {counts.map((c) => (
          <div key={c.label} className="rounded-2xl bg-card p-4 shadow-sm">
            <dt className="text-xs text-muted-foreground">{c.label}</dt>
            <dd className={cn("text-2xl font-semibold tabular-nums", c.alert && c.value > 0 && "text-destructive")}>
              {c.value}
            </dd>
          </div>
        ))}
      </dl>

      <p className="text-sm">
        <span className="text-muted-foreground">Last overdue check: </span>
        <span className={cn("font-medium", stale && "text-warning")}>
          {last === null ? "Never" : <RelativeTime ms={last} />}
        </span>
      </p>

      <Section title="Unconfirmed Notifications">
        <p className="text-sm text-muted-foreground">
          n8n accepted these but never confirmed the Discord post. Resending may post twice if only the confirmation was lost.
        </p>
        <OutboxList
          rows={health.unconfirmed}
          action={(row) => <RetryButton outboxId={row.id} label="Resend" pendingLabel="Resending…" />}
        />
      </Section>

      <Section title="Failed Deliveries" action={health.dead.length > 0 ? <RetryAllButton /> : null}>
        <OutboxList
          rows={health.dead}
          action={(row) => <RetryButton outboxId={row.id} label="Retry" pendingLabel="Retrying…" />}
        />
      </Section>

      <Section title="Recent Automation Failures">
        {health.failures.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing to review</p>
        ) : (
          <ul className="space-y-3">
            {health.failures.map((f) => (
              <li key={f.id} className="space-y-1 rounded-2xl bg-card p-4 shadow-sm">
                <p className="text-sm font-medium break-words">
                  {f.kind.replaceAll("_", " ")}
                  {f.workflow ? ` · ${f.workflow}` : ""}
                </p>
                {f.detail ? <p className="font-mono text-xs break-words text-muted-foreground">{f.detail}</p> : null}
                <p className="text-xs text-muted-foreground">
                  <RelativeTime ms={f.occurredAt} />
                  {f.loanId ? (
                    <>
                      {" · "}
                      <Link href={`/loans/${f.loanId}`} className="text-link hover:underline">
                        View Loan
                      </Link>
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

export function IntegrationTab() {
  const health = useAppQuery(api.admin.integrationHealth, {});

  if (health.status === "error") {
    failIfForbidden(health.error);
    return <ErrorState title="Couldn’t load integration status" />;
  }
  if (health.status === "pending") return <RowsSkeleton />;

  return (
    <div>
      <Health health={health.data} />
      <AdminFooterNote />
    </div>
  );
}
