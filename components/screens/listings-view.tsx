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
      <PageHeader title="My Listings" />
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
          <DropdownMenuItem render={<Link href={`/tools/${tool.id}/edit`} />}>Edit Tool</DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/incoming" />}>View Requests</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
            Delete Tool
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteToolDialog tool={tool} open={deleting} onOpenChange={setDeleting} />
    </li>
  );
}

function StatStickers({ tools }: { tools: MyToolCard[] }) {
  const { listed, onLoan, waiting } = listingStats(tools);
  return (
    <ul aria-label="Summary" className="mt-2 flex flex-wrap items-center gap-2">
      <li className={cn(STICKER, "bg-secondary text-secondary-foreground")}>{listed} listed</li>
      {onLoan > 0 ? (
        <li className={cn(STICKER, "bg-status-on-loan text-status-on-loan-foreground")}>{onLoan} on loan</li>
      ) : null}
      {waiting > 0 ? (
        <li>
          <Link
            href="/incoming"
            className={cn(
              STICKER,
              "relative bg-primary text-primary-foreground transition-[scale,box-shadow] duration-[120ms] before:absolute before:-inset-1 before:content-[''] hover:shadow-sm active:scale-[0.96]",
            )}
          >
            {plural(waiting, "request")} waiting
          </Link>
        </li>
      ) : null}
    </ul>
  );
}

function ListingsContent() {
  const result = useAppQuery(api.tools.listMine, {});
  if (result.status === "pending") {
    return (
      <>
        <PageHeader title="My Listings" />
        <ListingsListSkeleton />
      </>
    );
  }
  if (result.status === "error") {
    return (
      <>
        <PageHeader title="My Listings" />
        <ErrorState title="Couldn’t load your listings" />
      </>
    );
  }
  const tools = result.data;
  return (
    <>
      <PageHeader title="My Listings" description={tools.length > 0 ? <StatStickers tools={tools} /> : undefined} />
      {tools.length === 0 ? (
        <>
          <EmptyState
            illustration="empty-listings"
            title="You haven’t listed anything yet"
            body="Most loops start with a drill, a ladder or a tent. Listing takes about a minute."
            action={<LinkButton href="/tools/new">List a Tool</LinkButton>}
            secondaryAction={
              <LinkButton href="/tools" variant="outline">
                Browse Tools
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
