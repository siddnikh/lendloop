"use client";

import { CalendarDays, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ActionButton } from "@/components/app/action-button";
import { DateRangeField, type IsoRange } from "@/components/app/date-range-field";
import { BackLink } from "@/components/app/back-link";
import { DeleteToolDialog } from "@/components/app/delete-tool-dialog";
import { CancelRequestButton } from "@/components/app/loan-actions";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { StickyActionBar } from "@/components/app/sticky-action-bar";
import { AvailabilityBadge } from "@/components/app/tool-card";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { CategoryArt } from "@/components/brand/category-art";
import { LoopRings } from "@/components/brand/loop-rings";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, type Id, type ToolDetail } from "@/lib/convex-api";
import { useAppMutation, useAppQuery } from "@/lib/convex-hooks";
import { errorInfo, isInvalidId, isNotFound } from "@/lib/errors";
import { formatRange, loanDays, plural } from "@/lib/format";
import { categoryLabel, conditionLabel } from "@/lib/labels";
import { hasRealName, personName } from "@/lib/people";
import { cn } from "@/lib/utils";
import { useInView } from "@/components/screens/discover/use-in-view";

const NOTE_MAX = 280;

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
      action={<LinkButton href="/tools">Browse Tools</LinkButton>}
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
          body={`${tool.name} was removed by its owner or a moderator. Any loans you had on it are still in My Requests.`}
          action={<LinkButton href="/tools">Browse Tools</LinkButton>}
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
            <CategoryArt category={tool.category} size="hero" className="max-sm:h-28" />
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
                <AvailabilityBadge availability={tool.availability} />
              </div>
            </div>
          </header>

          <section aria-labelledby="about-heading" className="space-y-2">
            <h2 id="about-heading" className="text-base font-semibold">
              About This Tool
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
              <NeighbourAvatar name={tool.owner.firstName} you={tool.isMine} size="md" />
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {tool.isMine ? "You" : personName(tool.owner, "neighbour", { capitalize: true })}
                </p>
                {tool.owner.trustedLender ? <TrustedBadge /> : null}
              </div>
            </div>
          </section>

          <section aria-labelledby="bookings-heading" className="space-y-2">
            <h2 id="bookings-heading" className="text-base font-semibold">
              Upcoming Bookings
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
                          href="/incoming?status=out"
                          className={cn(
                            pill,
                            "relative transition-[background-color] duration-150 after:absolute after:-inset-1 hover:bg-accent",
                          )}
                          aria-label={`Booked ${label}, see who in Incoming Requests`}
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
            {tool.isMine ? <OwnerPanel tool={tool} /> : tool.myOpenRequest ? <PendingPanel tool={tool} /> : <RequestForm tool={tool} />}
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
        <h2 className="text-lg font-semibold">This Is Your Listing</h2>
        <p className="text-sm text-muted-foreground">Neighbours see it in Browse and can ask to borrow it.</p>
      </div>
      <div ref={panelRef} className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
        <LinkButton href={`/tools/${tool.id}/edit`} variant="outline" className="sm:flex-1 lg:flex-none xl:flex-1">
          <Pencil aria-hidden="true" />
          Edit Tool
        </LinkButton>
        <ActionButton
          variant="destructive"
          className="sm:flex-1 lg:flex-none xl:flex-1"
          disabled={tool.availability !== "available"}
          onClick={() => setDeleting(true)}
        >
          <Trash2 aria-hidden="true" />
          Delete Tool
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
          Edit Tool
        </LinkButton>
      </StickyActionBar>
    </div>
  );
}

function PendingPanel({ tool }: { tool: ToolDetail }) {
  const loan = tool.myOpenRequest!;
  const owner = personName(tool.owner, "lender");
  const named = hasRealName(tool.owner);
  const range = formatRange(loan.startDate, loan.endDate);
  const approved = loan.status === "approved";
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <LoopRings state={approved ? "linked" : "half"} size={44} className="text-foreground" />
        <h2 className="text-lg font-semibold text-balance">
          {approved ? "You’re Booked" : named ? `Request Sent to ${owner}` : "Request Sent"}
        </h2>
        <p className="text-pretty tabular-nums">
          {approved
            ? `${named ? owner : "The lender"} approved ${range}. Arrange pickup with ${named ? owner : "them"}.`
            : `You asked for ${range}. You’ll see ${named ? `${owner}’s` : "the lender’s"} answer in My Requests.`}
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <LinkButton href={`/loans/${loan.id}`} variant="outline" className="sm:flex-1">
          View Request
        </LinkButton>
        <CancelRequestButton loan={loan} variant="outline" className="sm:flex-1" />
      </div>
    </div>
  );
}

function RequestForm({ tool }: { tool: ToolDetail }) {
  const owner = personName(tool.owner, "lender");
  const formRef = useRef<HTMLFormElement>(null);
  const submitRef = useRef<HTMLDivElement>(null);
  const submitInView = useInView(submitRef);
  const [range, setRange] = useState<IsoRange | undefined>();
  const [note, setNote] = useState("");
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const { run, pending } = useAppMutation(api.loans.request, {
    success: `Request sent. We’ll tell ${owner} now.`,
    failure: "Couldn’t send your request.",
    inlineErrors: true,
    onError: (error) => {
      const info = errorInfo(error, "");
      if (info.code !== "UNKNOWN" && info.code !== "UNAUTHENTICATED") setInlineError(info.message);
    },
  });
  const complete = Boolean(range?.endDate);
  const showPickError = attempted && !complete;

  const openDates = () => {
    const field = document.getElementById("loan-dates");
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    field?.click();
  };

  return (
    <form
      ref={formRef}
      className="scroll-mt-20 space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setAttempted(true);
        if (!range?.endDate) {
          document.getElementById("loan-dates")?.focus();
          return;
        }
        setInlineError(null);
        const trimmed = note.trim();
        await run({
          toolId: tool.id,
          startDate: range.startDate,
          endDate: range.endDate,
          ...(trimmed ? { note: trimmed } : {}),
        });
      }}
    >
      <h2 className="text-lg font-semibold">Request to Borrow</h2>
      <div className="space-y-2">
        <Label htmlFor="loan-dates">When do you need it?</Label>
        <DateRangeField
          id="loan-dates"
          value={range}
          onChange={(next) => {
            setRange(next);
            setInlineError(null);
          }}
          booked={tool.bookedRanges}
          invalid={Boolean(inlineError) || showPickError}
          describedBy="loan-dates-help"
          disabled={pending}
        />
        <p
          id="loan-dates-help"
          aria-live="polite"
          className={cn("text-sm tabular-nums", inlineError || showPickError ? "text-destructive" : "text-muted-foreground")}
        >
          {inlineError ??
            (range?.endDate
              ? `${plural(loanDays(range.startDate, range.endDate), "day")} · ${formatRange(range.startDate, range.endDate, true)}`
              : showPickError
                ? "Pick a start and end date first."
                : "Up to 14 days. Booked days are greyed out.")}
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="loan-note">Message to {owner} (optional)</Label>
        <Textarea
          id="loan-note"
          name="note"
          autoComplete="off"
          maxLength={NOTE_MAX}
          value={note}
          disabled={pending}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. For a weekend shelf project. Can pick up Friday after 6…"
          className="min-h-24 text-base md:text-sm"
        />
        <p className="text-right text-xs text-muted-foreground tabular-nums">
          {note.length}/{NOTE_MAX}
        </p>
      </div>
      <div ref={submitRef} className="space-y-2">
        <ActionButton type="submit" size="lg" className="w-full" pending={pending} pendingLabel="Sending request…">
          Request to Borrow
        </ActionButton>
        <p className="text-center text-xs text-muted-foreground">
          {complete ? `We’ll tell ${owner} right away. You’ll see the answer in My Requests.` : "Pick your dates first."}
        </p>
      </div>
      <StickyActionBar visible={!submitInView}>
        {range?.endDate ? (
          <>
            <button
              type="button"
              onClick={openDates}
              className="min-w-0 flex-1 rounded-md text-left text-sm tabular-nums"
              aria-label={`Change dates, currently ${formatRange(range.startDate, range.endDate, true)}`}
            >
              <span className="block truncate font-medium">{formatRange(range.startDate, range.endDate, true)}</span>
              <span className="block text-muted-foreground">{plural(loanDays(range.startDate, range.endDate), "day")}</span>
            </button>
            <ActionButton
              type="button"
              size="lg"
              pending={pending}
              pendingLabel="Sending…"
              onClick={() => formRef.current?.requestSubmit()}
            >
              Request to Borrow
            </ActionButton>
          </>
        ) : (
          <ActionButton type="button" size="lg" className="flex-1" onClick={openDates}>
            <CalendarDays aria-hidden="true" />
            Pick Dates
          </ActionButton>
        )}
      </StickyActionBar>
    </form>
  );
}

export function ToolDetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading tool">
      <Skeleton className="h-10 w-24" />
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-8 lg:col-span-7">
          <div className="space-y-5">
            <Skeleton className="h-28 w-full rounded-2xl sm:h-40" />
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
