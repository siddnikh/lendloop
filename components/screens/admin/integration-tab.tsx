"use client";

import Link from "next/link";
import { RelativeTime } from "@/components/app/relative-time";
import { ErrorState } from "@/components/app/states";
import {
  AdminFooterNote,
  eventLabel,
  failIfForbidden,
  RetryAllButton,
  RetryButton,
  RowsSkeleton,
  type OutboxRow,
} from "@/components/screens/admin/common";
import { api, type IntegrationHealth } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { cn } from "@/lib/utils";

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-base leading-6 font-semibold">{title}</h4>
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
            <p className="text-sm font-medium break-words">{eventLabel(row.eventType)}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {row.attempts} attempts · HTTP {row.lastHttpStatus ?? "none"} · <RelativeTime ms={row.updatedAt} />
            </p>
            {row.lastError ? <p className="font-mono text-xs break-words text-muted-foreground">{row.lastError}</p> : null}
            <Link href={`/loans/${row.loanId}`} className="inline-block text-xs text-link hover:underline">
              View loan
            </Link>
          </div>
          {action(row)}
        </li>
      ))}
    </ul>
  );
}

function Health({ health }: { health: IntegrationHealth }) {
  const counts = [
    { label: "Pending", value: health.outbox.pending },
    { label: "Delivering", value: health.outbox.delivering },
    { label: "Delivered", value: health.outbox.delivered },
    { label: "Unconfirmed", value: health.outbox.unconfirmed, alert: true },
    { label: "Failed", value: health.outbox.dead, alert: true },
  ];

  return (
    <div className="space-y-8">
      <h4 className="sr-only">Notification queue right now</h4>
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

      <Section title="Unconfirmed notifications">
        <p className="text-sm text-muted-foreground">
          n8n accepted these but never confirmed the Discord post. Resending may post twice if only the confirmation was lost.
        </p>
        <OutboxList
          rows={health.unconfirmed}
          action={(row) => <RetryButton outboxId={row.id} label="Resend" pendingLabel="Resending…" />}
        />
      </Section>

      <Section title="Failed deliveries" action={health.dead.length > 0 ? <RetryAllButton /> : null}>
        <OutboxList
          rows={health.dead}
          action={(row) => <RetryButton outboxId={row.id} label="Retry" pendingLabel="Retrying…" />}
        />
      </Section>

      <Section title="Recent automation failures">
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
                        View loan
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
