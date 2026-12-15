"use client";

import { EllipsisVertical } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DeleteToolDialog } from "@/components/app/delete-tool-dialog";
import { PageHeader } from "@/components/app/page-header";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { AvailabilityBadge } from "@/components/app/tool-card";
import { CategoryTile } from "@/components/brand/category-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type MyToolCard } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { plural } from "@/lib/format";
import { categoryLabel, conditionLabel } from "@/lib/labels";

const LIST_A_TOOL = (
  <LinkButton href="/tools/new" className="hidden md:inline-flex">
    List a Tool
  </LinkButton>
);

function ListingRowSkeleton() {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-card p-4 shadow-sm" aria-hidden="true">
      <Skeleton className="size-10 shrink-0 rounded-sm" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-5 w-2/5" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
    </div>
  );
}

function ListingsListSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading your listings">
      {Array.from({ length: 4 }, (_, i) => (
        <ListingRowSkeleton key={i} />
      ))}
    </div>
  );
}

export function ListingsSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeader title="My Listings" action={LIST_A_TOOL} />
      <ListingsListSkeleton />
    </div>
  );
}

function ListingRow({ tool }: { tool: MyToolCard }) {
  const [deleting, setDeleting] = useState(false);
  return (
    <li className="flex items-start gap-3 rounded-xl bg-card p-4 shadow-sm sm:p-5">
      <CategoryTile category={tool.category} />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="min-w-0">
          <Link
            href={`/tools/${tool.id}`}
            className="block truncate text-base leading-6 font-semibold hover:underline"
          >
            {tool.name}
          </Link>
          <p className="truncate text-sm text-muted-foreground">
            {categoryLabel(tool.category)} · {conditionLabel(tool.condition)} condition
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <AvailabilityBadge availability={tool.availability} />
          {tool.pendingRequestCount > 0 ? (
            <Link href="/incoming" className="text-sm font-medium text-link tabular-nums hover:underline">
              {plural(tool.pendingRequestCount, "request")} waiting
            </Link>
          ) : null}
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon" className="size-10" aria-label={`Actions for ${tool.name}`} />
          }
        >
          <EllipsisVertical aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem render={<Link href={`/tools/${tool.id}/edit`} />}>Edit Tool</DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/incoming" />}>View Requests</DropdownMenuItem>
          <DropdownMenuItem className="text-destructive" onClick={() => setDeleting(true)}>
            Delete Tool
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteToolDialog tool={tool} open={deleting} onOpenChange={setDeleting} />
    </li>
  );
}

function summary(tools: MyToolCard[]) {
  const onLoan = tools.filter((t) => t.availability === "on_loan").length;
  const waiting = tools.reduce((sum, t) => sum + t.pendingRequestCount, 0);
  return `${tools.length} listed · ${onLoan} on loan · ${plural(waiting, "request")} waiting`;
}

function ListingsContent() {
  const result = useAppQuery(api.tools.listMine, {});
  if (result.status === "pending") {
    return (
      <>
        <PageHeader title="My Listings" action={LIST_A_TOOL} />
        <ListingsListSkeleton />
      </>
    );
  }
  if (result.status === "error") {
    return (
      <>
        <PageHeader title="My Listings" action={LIST_A_TOOL} />
        <ErrorState title="Couldn’t load your listings" />
      </>
    );
  }
  const tools = result.data;
  return (
    <>
      <PageHeader
        title="My Listings"
        description={tools.length > 0 ? summary(tools) : undefined}
        action={LIST_A_TOOL}
      />
      {tools.length === 0 ? (
        <EmptyState
          illustration="empty-listings"
          title="You haven’t listed anything yet"
          body="Most loops start with a drill, a ladder or a tent."
          action={<LinkButton href="/tools/new">List a Tool</LinkButton>}
        />
      ) : (
        <ul className="space-y-3">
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
