"use client";

import { CalendarDays, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ActionButton } from "@/components/app/action-button";
import { BackLink } from "@/components/app/back-link";
import { DeleteToolDialog } from "@/components/app/delete-tool-dialog";
import { MemberSince } from "@/components/app/member-since";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { StickyActionBar } from "@/components/app/sticky-action-bar";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { ToolPhoto } from "@/components/brand/tool-photo";
import { useInView } from "@/components/screens/discover/use-in-view";
import { AvailabilitySticker, availabilitySentence } from "@/components/tools/availability";
import { BorrowPanel } from "@/components/tools/request-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type Id, type ToolDetail } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { isInvalidId, isNotFound } from "@/lib/errors";
import { formatRange } from "@/lib/format";
import { categoryLabel, conditionLabel } from "@/lib/labels";
import { personName } from "@/lib/people";
import { cn } from "@/lib/utils";

export function ToolDetailView() {
  const { id } = useParams<{ id: string }>();
  return (
    <Retryable>
      <ToolDetailLoader toolId={id as Id<"tools">} />
    </Retryable>
  );
}

function ToolDetailLoader({ toolId }: { toolId: Id<"tools"> }) {
  const tool = useAppQuery(api.tools.get, { toolId });
  if (tool.status === "pending") return <ToolDetailSkeleton />;
  if (tool.status === "error") {
    if (isNotFound(tool.error) || isInvalidId(tool.error)) return <ToolNotFound />;
    return <ErrorState title="Couldn’t load this tool" />;
  }
  return <ToolDetailReady tool={tool.data} />;
}

function ToolNotFound() {
  return (
    <EmptyState
      illustration="no-results"
      title="We couldn’t find that tool"
      body="It may have been removed, or the link might be mistyped."
      action={<LinkButton href="/tools">Browse tools</LinkButton>}
    />
  );
}

function ToolDetailReady({ tool }: { tool: ToolDetail }) {
  if (tool.removed) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <BackLink href="/tools" label="Browse" />
        <EmptyState
          illustration="no-results"
          title="This tool is no longer listed"
          body={`${tool.name} was removed by its lender or a moderator. Any loans you had on it are still in Borrowing.`}
          action={<LinkButton href="/tools">Browse tools</LinkButton>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <BackLink href="/tools" label="Browse" />
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-8 lg:col-span-7">
          <header className="space-y-5">
            <ToolPhoto
              photoUrl={tool.photoUrl}
              category={tool.category}
              name={tool.name}
              priority
              labelStock
              sizes="(min-width: 1024px) 640px, 100vw"
              className="aspect-[4/3] rounded-2xl sm:aspect-[16/10]"
            />
            <div className="min-w-0 space-y-3">
              <h1 className="font-display text-[1.75rem] leading-[2.125rem] font-[650] tracking-[-0.02em] break-words text-balance md:text-[2rem] md:leading-[2.375rem]">
                {tool.name}
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-6 items-center rounded-full bg-secondary px-2.5 text-xs font-medium">
                  {categoryLabel(tool.category)}
                </span>
                <span className="inline-flex h-6 items-center rounded-full bg-secondary px-2.5 text-xs font-medium">
                  {conditionLabel(tool.condition)} condition
                </span>
                <AvailabilitySticker detail={tool.availabilityDetail} />
              </div>
              {!tool.isMine && tool.availabilityDetail.status !== "available" ? (
                <p className="text-sm text-muted-foreground text-pretty">{availabilitySentence(tool.availabilityDetail)}</p>
              ) : null}
            </div>
          </header>

          <section aria-labelledby="about-heading" className="space-y-2">
            <h2 id="about-heading" className="text-base font-semibold">
              About this tool
            </h2>
            {tool.description ? (
              <p className="max-w-[65ch] whitespace-pre-line break-words text-pretty">{tool.description}</p>
            ) : (
              <p className="text-muted-foreground">No description yet. Ask the lender in your request message.</p>
            )}
          </section>

          <section aria-labelledby="lender-heading" className="space-y-3">
            <h2 id="lender-heading" className="text-base font-semibold">
              Lender
            </h2>
            <div className="flex items-center gap-3">
              <NeighbourAvatar name={tool.owner.firstName} you={tool.isMine} imageUrl={tool.owner.imageUrl} size="lg" />
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {tool.isMine ? "You" : personName(tool.owner, "neighbour", { capitalize: true })}
                </p>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {tool.owner.trustedLender ? <TrustedBadge /> : null}
                  <MemberSince ms={tool.owner.memberSince} />
                </p>
              </div>
            </div>
          </section>

          <section aria-labelledby="bookings-heading" className="space-y-2">
            <h2 id="bookings-heading" className="text-base font-semibold">
              Upcoming bookings
            </h2>
            {tool.bookedRanges.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {tool.bookedRanges.map((r) => {
                  const label = formatRange(r.startDate, r.endDate);
                  const pill =
                    "inline-flex h-8 items-center gap-1.5 rounded-full bg-secondary px-3 text-sm font-medium tabular-nums";
                  return (
                    <li key={`${r.startDate}-${r.endDate}`}>
                      {tool.isMine ? (
                        <Link
                          href="/incoming#out"
                          className={cn(
                            pill,
                            "relative transition-[background-color] duration-150 after:absolute after:-inset-1 hover:bg-accent",
                          )}
                          aria-label={`Booked ${label}, see who in Lending`}
                        >
                          <CalendarDays aria-hidden="true" className="size-3.5" />
                          {label}
                        </Link>
                      ) : (
                        <span className={pill}>
                          <CalendarDays aria-hidden="true" className="size-3.5" />
                          <span className="sr-only">Booked </span>
                          {label}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No bookings yet. Any dates in the next 60&nbsp;days are open.</p>
            )}
          </section>
        </div>

        <aside className="lg:col-span-5">
          <div className="rounded-xl bg-card p-5 shadow-sm sm:p-6 lg:sticky lg:top-24">
            {tool.isMine ? <OwnerPanel tool={tool} /> : <BorrowPanel tool={tool} placement="page" />}
          </div>
        </aside>
      </div>
    </div>
  );
}

function OwnerPanel({ tool }: { tool: ToolDetail }) {
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);
  const panelInView = useInView(panelRef);
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">This is your listing</h2>
        <p className="text-sm text-muted-foreground">Neighbours see it in Browse and can ask to borrow it.</p>
      </div>
      <div ref={panelRef} className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
        <LinkButton href={`/tools/${tool.id}/edit`} variant="outline" className="sm:flex-1 lg:flex-none xl:flex-1">
          <Pencil aria-hidden="true" />
          Edit tool
        </LinkButton>
        <ActionButton
          variant="destructive"
          className="sm:flex-1 lg:flex-none xl:flex-1"
          disabled={tool.availability !== "available"}
          onClick={() => setDeleting(true)}
        >
          <Trash2 aria-hidden="true" />
          Delete tool
        </ActionButton>
      </div>
      {tool.availability !== "available" ? (
        <p className="text-sm text-muted-foreground">You can delete it once the current loan or booking is over.</p>
      ) : null}
      <Link href="/incoming" className="-my-2.5 inline-flex py-2.5 text-sm text-link underline-offset-4 hover:underline">
        See requests for your tools
      </Link>
      <DeleteToolDialog
        tool={tool}
        open={deleting}
        onOpenChange={setDeleting}
        onDeleted={() => router.push("/listings")}
      />
      <StickyActionBar visible={!panelInView}>
        <LinkButton href={`/tools/${tool.id}/edit`} variant="outline" size="lg" className="flex-1">
          <Pencil aria-hidden="true" />
          Edit tool
        </LinkButton>
      </StickyActionBar>
    </div>
  );
}

export function ToolDetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading tool">
      <Skeleton className="h-10 w-24" />
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-8 lg:col-span-7">
          <div className="space-y-5">
            <Skeleton className="aspect-[4/3] w-full rounded-2xl sm:aspect-[16/10]" />
            <div className="space-y-3">
              <Skeleton className="h-9 w-3/4" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-20 rounded-full" />
                <Skeleton className="h-6 w-28 rounded-full" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
        <div className="lg:col-span-5">
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
