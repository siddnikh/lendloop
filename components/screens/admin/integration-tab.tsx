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

function RetryButton({ outboxId }: { outboxId: IntegrationHealth["dead"][number]["id"] }) {
  const { run, pending } = useAppMutation(api.admin.retryOutbox, {
    success: "Delivery queued again",
    failure: "Couldn’t retry the delivery.",
  });
  return (
    <ActionButton variant="outline" pending={pending} pendingLabel="Retrying…" onClick={() => void run({ outboxId })}>
      Retry
    </ActionButton>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg leading-7 font-semibold">{title}</h2>
      {children}
    </section>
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
    { label: "Dead", value: health.outbox.dead },
  ];

  return (
    <div className="space-y-8">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {counts.map((c) => (
          <div key={c.label} className="rounded-xl bg-card p-4 shadow-sm">
            <dt className="text-xs text-muted-foreground">{c.label}</dt>
            <dd className={cn("text-2xl font-semibold tabular-nums", c.label === "Dead" && c.value > 0 && "text-destructive")}>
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

      <Section title="Dead Deliveries">
        {health.dead.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing to review</p>
        ) : (
          <ul className="space-y-3">
            {health.dead.map((row) => (
              <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-card p-4 shadow-sm">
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
                <RetryButton outboxId={row.id} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Recent Automation Failures">
        {health.failures.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing to review</p>
        ) : (
          <ul className="space-y-3">
            {health.failures.map((f) => (
              <li key={f.id} className="space-y-1 rounded-xl bg-card p-4 shadow-sm">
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
