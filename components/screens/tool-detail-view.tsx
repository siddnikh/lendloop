"use client";

import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton } from "@/components/app/action-button";
import { DateRangeField, type IsoRange } from "@/components/app/date-range-field";
import { DeleteToolDialog } from "@/components/app/delete-tool-dialog";
import { CancelRequestButton } from "@/components/app/loan-actions";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { AvailabilityBadge } from "@/components/app/tool-card";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { CategoryTile } from "@/components/brand/category-icon";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, type Id, type ToolDetail } from "@/lib/convex-api";
import { useAppMutation, useAppQuery } from "@/lib/convex-hooks";
import { errorInfo, isInvalidId, isNotFound } from "@/lib/errors";
import { formatRange, loanDays, plural } from "@/lib/format";
import { categoryLabel, conditionLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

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

function BackLink() {
  return (
    <Link
      href="/tools"
      className="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      Browse
    </Link>
  );
}

function ToolDetailReady({ tool }: { tool: ToolDetail }) {
  if (tool.removed) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <BackLink />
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
      <BackLink />
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-8 lg:col-span-7">
          <header className="flex items-start gap-4">
            <CategoryTile category={tool.category} size="lg" />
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
              <span
                aria-hidden="true"
                className="flex size-10 items-center justify-center rounded-full bg-accent font-semibold"
              >
                {tool.owner.firstName.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate font-medium">{tool.isMine ? "You" : tool.owner.firstName}</p>
                {tool.owner.trustedLender ? <TrustedBadge /> : null}
              </div>
            </div>
          </section>

          <section aria-labelledby="bookings-heading" className="space-y-2">
            <h2 id="bookings-heading" className="text-base font-semibold">
              Upcoming bookings
            </h2>
            {tool.bookedRanges.length > 0 ? (
              <p className="text-sm tabular-nums">
                Booked {tool.bookedRanges.map((r) => formatRange(r.startDate, r.endDate)).join(", ")}
              </p>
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
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">This is your listing</h2>
        <p className="text-sm text-muted-foreground">Neighbours see it in Browse and can ask to borrow it.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
        <LinkButton href={`/tools/${tool.id}/edit`} variant="outline" className="flex-1">
          <Pencil aria-hidden="true" />
          Edit Tool
        </LinkButton>
        <ActionButton
          variant="destructive"
          className="flex-1"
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
      <Link href="/incoming" className="inline-flex text-sm text-link underline-offset-4 hover:underline">
        See requests for your tools
      </Link>
      <DeleteToolDialog
        tool={tool}
        open={deleting}
        onOpenChange={setDeleting}
        onDeleted={() => router.push("/listings")}
      />
    </div>
  );
}

function PendingPanel({ tool }: { tool: ToolDetail }) {
  const loan = tool.myOpenRequest!;
  const owner = tool.owner.firstName;
  const range = formatRange(loan.startDate, loan.endDate);
  const approved = loan.status === "approved";
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{approved ? "You’re booked" : "Request sent"}</h2>
        <p className="text-pretty tabular-nums">
          {approved
            ? `${owner} approved ${range}. Arrange pickup with ${owner}.`
            : `You asked for ${range}. Waiting for ${owner}.`}
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <LinkButton href={`/loans/${loan.id}`} variant="outline" className="flex-1">
          View Request
        </LinkButton>
        <CancelRequestButton loan={loan} className="flex-1" />
      </div>
    </div>
  );
}

function RequestForm({ tool }: { tool: ToolDetail }) {
  const owner = tool.owner.firstName;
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

  return (
    <form
      className="space-y-5"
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
      <h2 className="text-lg font-semibold">Request to borrow</h2>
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
                : "Up to 14 days. Booked days are greyed out.")}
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
      <div className="space-y-2">
        <ActionButton type="submit" size="lg" className="w-full" pending={pending} pendingLabel="Sending request…">
          Request to Borrow
        </ActionButton>
        <p className="text-center text-xs text-muted-foreground">
          {complete ? `${owner} will be notified. You’ll see the answer in My Requests.` : "Pick your dates first."}
        </p>
      </div>
    </form>
  );
}

export function ToolDetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading tool">
      <Skeleton className="h-10 w-24" />
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-8 lg:col-span-7">
          <div className="flex gap-4">
            <Skeleton className="size-16 rounded-md" />
            <div className="flex-1 space-y-3">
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
