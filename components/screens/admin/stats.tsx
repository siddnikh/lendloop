"use client";

import type { FunctionReturnType } from "convex/server";
import { CalendarClock, CheckCheck, Handshake, MessageCircleReply, Tags, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErrorState } from "@/components/app/states";
import { ToolPhoto } from "@/components/brand/tool-photo";
import { AdminSectionHeader, failIfForbidden } from "@/components/screens/admin/common";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { plural } from "@/lib/format";
import { categoryLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

type Stats = FunctionReturnType<typeof api.admin.stats>;

const HOUR_MS = 3_600_000;
const weekFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

function percent(part: number, whole: number): string | null {
  return whole === 0 ? null : `${Math.round((part / whole) * 100)}%`;
}

export function formatDuration(ms: number): string {
  if (ms < HOUR_MS) return plural(Math.max(1, Math.round(ms / 60_000)), "minute");
  if (ms < 48 * HOUR_MS) return plural(Math.round(ms / HOUR_MS), "hour");
  return plural(Math.round(ms / (24 * HOUR_MS)), "day");
}

function StatTile({
  icon: Icon,
  label,
  value,
  context,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  context: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-card p-4 shadow-sm">
      <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        {label}
      </dt>
      <dd className="text-3xl leading-9 font-semibold tracking-tight tabular-nums">{value}</dd>
      <dd className="text-xs text-muted-foreground text-pretty">{context}</dd>
    </div>
  );
}

function ChartCard({ title, caption, children }: { title: string; caption: ReactNode; children: ReactNode }) {
  return (
    <figure className="flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-sm">
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold">{title}</h3>
        <figcaption className="text-xs text-muted-foreground text-pretty">{caption}</figcaption>
      </div>
      {children}
    </figure>
  );
}

function WeeklyRequests({ weekly }: { weekly: Stats["requests"]["weekly"] }) {
  const max = Math.max(1, ...weekly.map((w) => w.count));
  const first = weekly[0];
  return (
    <ChartCard title="Requests per week" caption="Every request neighbours made, in rolling 7-day weeks. The last bar is the past 7 days.">
      <div className="flex h-32 items-end gap-1.5" aria-hidden="true">
        {weekly.map((w, i) => {
          const last = i === weekly.length - 1;
          return (
            <Tooltip key={w.weekStart}>
              <TooltipTrigger
                render={<div />}
                className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
              >
                <span className={cn("text-xs tabular-nums", last ? "font-semibold" : "text-muted-foreground opacity-0 group-hover:opacity-100")}>
                  {w.count}
                </span>
                <span
                  className={cn(
                    "w-full rounded-t-[4px] bg-primary transition-opacity",
                    w.count === 0 && "bg-border",
                    !last && "opacity-80 group-hover:opacity-100",
                  )}
                  style={{ height: `${Math.max(2, (w.count / max) * 100)}%` }}
                />
              </TooltipTrigger>
              <TooltipContent>
                Week from {weekFormat.format(w.weekStart)}: {plural(w.count, "request")}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
      <div className="flex justify-between border-t border-border pt-1.5 text-xs text-muted-foreground" aria-hidden="true">
        <span>{first ? weekFormat.format(first.weekStart) : null}</span>
        <span>Past 7 days</span>
      </div>
      <ul className="sr-only">
        {weekly.map((w) => (
          <li key={w.weekStart}>
            Week from {weekFormat.format(w.weekStart)}: {plural(w.count, "request")}
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}

function ListingsByCategory({ listings }: { listings: Stats["listings"] }) {
  const max = Math.max(1, ...listings.byCategory.map((c) => c.count));
  return (
    <ChartCard title="Active listings by category" caption={`${plural(listings.total, "tool")} listed right now.`}>
      {listings.byCategory.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing listed yet. Neighbours’ tools will show here by category.</p>
      ) : (
        <ul className="space-y-2">
          {listings.byCategory.map((c) => (
            <li key={c.category} className="grid grid-cols-[minmax(0,8rem)_1fr_2rem] items-center gap-2 text-sm">
              <span className="truncate">{categoryLabel(c.category)}</span>
              <span className="h-3 rounded-r-[4px] bg-primary" style={{ width: `${Math.max(4, (c.count / max) * 100)}%` }} aria-hidden="true" />
              <span className="text-right font-medium tabular-nums">{c.count}</span>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}

function MostBorrowed({ tools }: { tools: Stats["mostBorrowed"] }) {
  return (
    <ChartCard title="Most borrowed tools" caption="Counted from approved loans, including ones already returned.">
      {tools.length === 0 ? (
        <p className="text-sm text-muted-foreground">No loans approved yet. The most popular tools will show here.</p>
      ) : (
        <ol className="space-y-2">
          {tools.map((tool, i) => (
            <li key={tool.id} className="flex items-center gap-3">
              <span className="w-4 shrink-0 text-right font-mono text-xs text-muted-foreground tabular-nums">{i + 1}</span>
              <ToolPhoto photoUrl={tool.photoUrl} category={tool.category} name={tool.name} className="size-10 rounded-lg" sizes="40px" />
              <span className="min-w-0 flex-1">
                {tool.removed ? (
                  <span className="block truncate text-sm font-medium">{tool.name}</span>
                ) : (
                  <Link href={`/tools/${tool.id}`} className="block truncate text-sm font-medium hover:underline">
                    {tool.name}
                  </Link>
                )}
                <span className="block text-xs text-muted-foreground">
                  {categoryLabel(tool.category)}
                  {tool.removed ? " · listing removed" : ""}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{plural(tool.timesBorrowed, "loan")}</span>
            </li>
          ))}
        </ol>
      )}
    </ChartCard>
  );
}

function StatsSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="space-y-2 rounded-2xl bg-card p-4 shadow-sm">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-16" />
            <Skeleton className="h-3 w-40" />
          </div>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-56 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

function StatsBody({ stats }: { stats: Stats }) {
  const approval = percent(stats.approval.approved, stats.approval.answered);
  const onTime = percent(stats.returns.onTime, stats.returns.returned);
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
        <StatTile
          icon={Users}
          label="Neighbours"
          value={stats.neighbours.total}
          context={stats.neighbours.newLast7Days > 0 ? `${stats.neighbours.newLast7Days} joined in the last 7 days` : "Nobody new in the last 7 days"}
        />
        <StatTile
          icon={Tags}
          label="Active listings"
          value={stats.listings.total}
          context={stats.listings.byCategory[0] ? `Most in ${categoryLabel(stats.listings.byCategory[0].category).toLowerCase()}` : "Nothing listed yet"}
        />
        <StatTile
          icon={Handshake}
          label="Requests, last 7 days"
          value={stats.requests.last7Days}
          context={`${stats.requests.last30Days} in the last 30 days`}
        />
        <StatTile
          icon={CheckCheck}
          label="Approval rate"
          value={approval ?? "No data"}
          context={
            stats.approval.answered > 0
              ? `${stats.approval.approved} of ${plural(stats.approval.answered, "answered request")} said yes`
              : "No request has been answered yet"
          }
        />
        <StatTile
          icon={MessageCircleReply}
          label="Average reply time"
          value={stats.replyTime.averageMs === null ? "No data" : formatDuration(stats.replyTime.averageMs)}
          context={
            stats.replyTime.answered > 0
              ? `From request to yes or no, over ${plural(stats.replyTime.answered, "answer")}`
              : "Shows once lenders start answering"
          }
        />
        <StatTile
          icon={CalendarClock}
          label="Returned on time"
          value={onTime ?? "No data"}
          context={
            stats.returns.returned > 0
              ? `${stats.returns.onTime} of ${plural(stats.returns.returned, "return")} came back by the end date`
              : "No tool has been returned yet"
          }
        />
      </dl>
      <div className="grid gap-3 lg:grid-cols-3">
        <WeeklyRequests weekly={stats.requests.weekly} />
        <ListingsByCategory listings={stats.listings} />
        <MostBorrowed tools={stats.mostBorrowed} />
      </div>
      {stats.capped ? (
        <p className="text-xs text-muted-foreground">Counted from the most recent 2,000 records of each kind.</p>
      ) : null}
    </div>
  );
}

export function StatsSection() {
  const stats = useAppQuery(api.admin.stats, {});
  let body: ReactNode;
  if (stats.status === "error") {
    failIfForbidden(stats.error);
    body = <ErrorState title="Couldn’t load the stats" className="rounded-2xl bg-card py-8" />;
  } else if (stats.status !== "success") {
    body = <StatsSkeleton />;
  } else {
    body = <StatsBody stats={stats.data} />;
  }
  return (
    <section aria-labelledby="stats-heading" data-tour="admin-stats" className="space-y-4">
      <AdminSectionHeader
        id="stats-heading"
        title="Stats"
        purpose="How the neighbourhood is using LendLoop. Numbers to watch over time, not things to act on."
      />
      {body}
    </section>
  );
}
