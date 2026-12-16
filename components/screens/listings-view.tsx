"use client";

import { EllipsisVertical } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DeleteToolDialog } from "@/components/app/delete-tool-dialog";
import { PageHeader } from "@/components/app/page-header";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { AvailabilityBadge } from "@/components/app/tool-card";
import { ToolPhoto } from "@/components/brand/tool-photo";
import { EmptyGuide } from "@/components/screens/mine/empty-guide";
import { listingStats } from "@/components/screens/mine/loan-copy";
import { ROW_CARD, RowLink } from "@/components/screens/mine/row-bits";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type MyToolCard } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { plural } from "@/lib/format";
import { categoryLabel, conditionLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

const LIST_GRID = "grid gap-3 lg:grid-cols-2";
const STICKER =
  "inline-flex h-8 items-center rounded-full px-3 text-sm font-semibold tabular-nums shadow-xs ring-2 ring-card";

function ListingRowSkeleton() {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-card p-4 shadow-sm sm:gap-4 sm:p-5" aria-hidden="true">
      <Skeleton className="size-12 shrink-0 rounded-[14px]" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-6 w-2/5" />
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <Skeleton className="size-10 shrink-0 rounded-full" />
    </div>
  );
}

function ListingsListSkeleton() {
  return (
    <div className={LIST_GRID} role="status" aria-label="Loading your listings">
      {Array.from({ length: 4 }, (_, i) => (
        <ListingRowSkeleton key={i} />
      ))}
    </div>
  );
}

export function ListingsSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeader title="My tools" />
      <ListingsListSkeleton />
    </div>
  );
}

function ListingRow({ tool }: { tool: MyToolCard }) {
  const [deleting, setDeleting] = useState(false);
  return (
    <li className={cn(ROW_CARD, "flex items-start gap-3 sm:gap-4")}>
      <ToolPhoto photoUrl={tool.photoUrl} category={tool.category} name={tool.name} className="size-12 rounded-[14px]" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="min-w-0">
          <h2 className="text-base leading-6 font-semibold">
            <RowLink href={`/tools/${tool.id}`} className="line-clamp-2 break-words">
              {tool.name}
            </RowLink>
          </h2>
          <p className="truncate text-sm text-muted-foreground">
            {categoryLabel(tool.category)} · {conditionLabel(tool.condition)} condition
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <AvailabilityBadge availability={tool.availability} />
          {tool.pendingRequestCount > 0 ? (
            <Link
              href="/incoming"
              className="relative z-10 -my-2 inline-flex min-h-10 items-center text-sm font-medium text-link tabular-nums underline-offset-4 hover:underline"
            >
              {plural(tool.pendingRequestCount, "request")} waiting
            </Link>
          ) : null}
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="relative z-10 -mt-1 -mr-1 size-10 rounded-full"
              aria-label={`Actions for ${tool.name}`}
            />
          }
        >
          <EllipsisVertical aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem render={<Link href={`/tools/${tool.id}/edit`} />}>Edit tool</DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/incoming" />}>View requests</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
            Delete tool
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteToolDialog tool={tool} open={deleting} onOpenChange={setDeleting} />
    </li>
  );
}

const SEGMENTS = [
  { key: "freeNow", label: "free now", swatch: "bg-status-available-foreground" },
  {
    key: "bookedAhead",
    label: "booked ahead",
    // Free today like the green segment, so it shares the colour, striped for the booking to come.
    swatch:
      "bg-[repeating-linear-gradient(135deg,var(--status-available-foreground)_0_2px,transparent_2px_5px)] ring-1 ring-inset ring-status-available-foreground",
  },
  { key: "onLoan", label: "on loan", swatch: "bg-status-on-loan ring-1 ring-inset ring-status-on-loan-foreground/25" },
] as const;

function ToolsBreakdown({ tools }: { tools: MyToolCard[] }) {
  const stats = listingStats(tools);
  return (
    <div className="mt-2 w-full max-w-md space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-base font-semibold text-foreground">{plural(stats.listed, "tool")} listed</p>
        {stats.waiting > 0 ? (
          <Link
            href="/incoming"
            className={cn(
              STICKER,
              "relative bg-primary text-primary-foreground transition-[scale,box-shadow] duration-[120ms] before:absolute before:-inset-1 before:content-[''] hover:shadow-sm active:scale-[0.96]",
            )}
          >
            {plural(stats.waiting, "request")} waiting
          </Link>
        ) : null}
      </div>
      {/* The legend below carries the same numbers as text, so the bar is hidden from screen readers. */}
      <div aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted">
        {SEGMENTS.map((s) =>
          stats[s.key] > 0 ? (
            <span
              key={s.key}
              className={cn("h-full first:rounded-l-full last:rounded-r-full", s.swatch)}
              style={{ flexGrow: stats[s.key], flexBasis: 0 }}
            />
          ) : null,
        )}
      </div>
      <ul aria-label="Your tools right now" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {SEGMENTS.map((s) => (
          <li key={s.key} className={cn("inline-flex items-center gap-1.5", stats[s.key] === 0 && "opacity-60")}>
            <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", s.swatch)} />
            <span>
              <span className="font-semibold text-foreground tabular-nums">{stats[s.key]}</span> {s.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ListingsContent() {
  const result = useAppQuery(api.tools.listMine, {});
  if (result.status === "pending") {
    return (
      <>
        <PageHeader title="My tools" />
        <ListingsListSkeleton />
      </>
    );
  }
  if (result.status === "error") {
    return (
      <>
        <PageHeader title="My tools" />
        <ErrorState title="Couldn’t load your listings" />
      </>
    );
  }
  const tools = result.data;
  return (
    <>
      <PageHeader title="My tools" description={tools.length > 0 ? <ToolsBreakdown tools={tools} /> : undefined} />
      {tools.length === 0 ? (
        <>
          <EmptyState
            illustration="empty-listings"
            title="You haven’t listed anything yet"
            body="Most loops start with a drill, a ladder or a tent. Listing takes about a minute."
            action={<LinkButton href="/tools/new">List a tool</LinkButton>}
            secondaryAction={
              <LinkButton href="/tools" variant="outline">
                Browse tools
              </LinkButton>
            }
          />
          <EmptyGuide kind="great-listing" />
        </>
      ) : (
        <ul className={LIST_GRID}>
          {tools.map((tool) => (
            <ListingRow key={tool.id} tool={tool} />
          ))}
        </ul>
      )}
    </>
  );
}

export function ListingsView() {
  return (
    <div className="space-y-6">
      <Retryable>
        <ListingsContent />
      </Retryable>
    </div>
  );
}
