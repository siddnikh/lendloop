"use client";

import { BellRing, CalendarDays } from "lucide-react";
import { useRef, useState } from "react";
import { ActionButton } from "@/components/app/action-button";
import { CancelRequestButton } from "@/components/app/loan-actions";
import { LinkButton } from "@/components/app/states";
import { StickyActionBar } from "@/components/app/sticky-action-bar";
import { LoopRings } from "@/components/brand/loop-rings";
import { RequestSentNotice } from "@/components/app/request-sent-notice";
import { useInView } from "@/components/screens/discover/use-in-view";
import { BorrowCalendar } from "@/components/tools/borrow-calendar";
import { availabilitySentence } from "@/components/tools/availability";
import { NotifyButton } from "@/components/tools/notify-button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, type ToolDetail } from "@/lib/convex-api";
import { useAppMutation } from "@/lib/convex-hooks";
import type { IsoRange } from "@/lib/blocked-dates";
import { errorInfo } from "@/lib/errors";
import { formatDay, formatRange, loanDays, plural } from "@/lib/format";
import { hasRealName, personName } from "@/lib/people";
import { cn } from "@/lib/utils";

const NOTE_MAX = 280;

/** Everything a borrower needs to act on a tool: notify, request, or see their pending request. */
export function BorrowPanel({ tool, placement }: { tool: ToolDetail; placement: "page" | "modal" }) {
  if (tool.myOpenRequest) return <PendingPanel tool={tool} />;
  return (
    <div className="space-y-6">
      {tool.availabilityDetail.status === "on_loan" ? <OutNotice tool={tool} /> : null}
      <RequestForm tool={tool} placement={placement} />
    </div>
  );
}

function OutNotice({ tool }: { tool: ToolDetail }) {
  return (
    <div className="space-y-3 rounded-2xl bg-secondary p-4">
      <p className="flex gap-2 text-sm text-pretty">
        <BellRing aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          {availabilitySentence(tool.availabilityDetail)}{" "}
          {tool.watching ? "Your alert is on. We’ll let you know in the bell and on Discord." : ""}
        </span>
      </p>
      <NotifyButton tool={tool} long className="w-full" />
    </div>
  );
}

export function PendingPanel({ tool }: { tool: ToolDetail }) {
  const loan = tool.myOpenRequest!;
  const owner = personName(tool.owner, "lender");
  const named = hasRealName(tool.owner);
  const range = formatRange(loan.startDate, loan.endDate);
  const approved = loan.status === "approved";
  return (
    <div className="space-y-5">
      {approved ? (
        <div className="space-y-3">
          <LoopRings state="linked" size={44} className="text-foreground" />
          <h2 className="text-lg font-semibold text-balance">You’re booked</h2>
          <p className="text-pretty tabular-nums">
            {`${named ? owner : "The lender"} has said yes. Collect it on ${formatDay(loan.startDate, true)} and bring it back by ${formatDay(loan.endDate, true)}.`}
          </p>
        </div>
      ) : (
        <RequestSentNotice counterpart={tool.owner}>
          <p className="pt-1 text-sm text-pretty tabular-nums">You asked for {range}.</p>
        </RequestSentNotice>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <LinkButton href={`/loans/${loan.id}`} variant="outline" className="sm:flex-1">
          View request
        </LinkButton>
        <CancelRequestButton loan={loan} variant="outline" className="sm:flex-1" />
      </div>
    </div>
  );
}

function RequestForm({ tool, placement }: { tool: ToolDetail; placement: "page" | "modal" }) {
  const owner = personName(tool.owner, "lender");
  const formRef = useRef<HTMLFormElement>(null);
  const submitRef = useRef<HTMLDivElement>(null);
  const submitInView = useInView(submitRef);
  const [range, setRange] = useState<IsoRange | undefined>();
  const [note, setNote] = useState("");
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const { run, pending } = useAppMutation(api.loans.request, {
    success: `Request sent. We’ll let ${owner} know.`,
    failure: "Couldn’t send your request.",
    inlineErrors: true,
    onError: (error) => {
      const info = errorInfo(error, "");
      if (info.code !== "UNKNOWN" && info.code !== "UNAUTHENTICATED") setInlineError(info.message);
    },
  });
  const complete = Boolean(range?.endDate);
  const showPickError = attempted && !complete;
  const fieldId = `loan-dates-${placement}`;
  const helpId = `${fieldId}-help`;
  const out = tool.availabilityDetail.status === "on_loan";
  const myBooking =
    tool.myOpenRequest?.status === "approved"
      ? { startDate: tool.myOpenRequest.startDate, endDate: tool.myOpenRequest.endDate }
      : null;

  const focusDates = () => {
    const field = document.getElementById(fieldId);
    field?.scrollIntoView({ behavior: "smooth", block: "center" });
    field?.querySelector<HTMLButtonElement>("button[tabindex='0']")?.focus({ preventScroll: true });
  };

  return (
    <form
      ref={formRef}
      className="scroll-mt-20 space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setAttempted(true);
        if (!range?.endDate) {
          focusDates();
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
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{out ? "Or ask for later dates" : "Ask to borrow"}</h2>
        <p className="text-sm text-muted-foreground text-pretty">
          Pick your dates and add a note. {owner} gets a ping and says yes or no.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor={fieldId}>When do you need it?</Label>
        <BorrowCalendar
          id={fieldId}
          value={range}
          onChange={(next) => {
            setRange(next);
            setInlineError(null);
          }}
          blocked={tool.blockedRanges}
          ownerName={owner}
          myBooking={myBooking}
          invalid={Boolean(inlineError) || showPickError}
          describedBy={helpId}
          disabled={pending}
        />
        {inlineError || showPickError ? (
          <p id={helpId} role="alert" className="text-sm text-destructive">
            {inlineError ?? "Pick the day you’ll collect it and the day you’ll bring it back."}
          </p>
        ) : (
          <span id={helpId} className="sr-only">
            Up to 14 days. Greyed days say why when you focus them.
          </span>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor={`loan-note-${placement}`}>Message to {owner} (optional)</Label>
        <Textarea
          id={`loan-note-${placement}`}
          name="note"
          autoComplete="off"
          maxLength={NOTE_MAX}
          value={note}
          disabled={pending}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. For a weekend shelf project. I can pick it up Friday after 6…"
          className="min-h-20 text-base md:text-sm"
        />
        <p className="text-right text-xs text-muted-foreground tabular-nums">
          {note.length}/{NOTE_MAX}
        </p>
      </div>
      <div
        ref={submitRef}
        className={cn(
          "space-y-2",
          placement === "modal" &&
            "sticky bottom-0 z-10 -mx-5 border-t border-border/70 bg-popover/95 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6",
        )}
      >
        <ActionButton type="submit" size="lg" className="w-full" pending={pending} pendingLabel="Sending request…">
          Ask to borrow
          {range?.endDate ? (
            <span className="font-normal tabular-nums opacity-80">· {plural(loanDays(range.startDate, range.endDate), "day")}</span>
          ) : null}
        </ActionButton>
        <p className="text-center text-xs text-muted-foreground">
          {complete ? `We’ll tell ${owner} right away. You’ll see the answer in Borrowing.` : "Pick your dates first."}
        </p>
      </div>
      {placement === "page" ? (
        <StickyActionBar visible={!submitInView}>
          {range?.endDate ? (
            <>
              <button
                type="button"
                onClick={focusDates}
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
                pendingLabel="Sending request…"
                onClick={() => formRef.current?.requestSubmit()}
              >
                Ask to borrow
              </ActionButton>
            </>
          ) : out ? (
            <>
              <NotifyButton tool={tool} size="lg" className="flex-1" />
              <ActionButton type="button" size="lg" variant="outline" className="flex-1" onClick={focusDates}>
                <CalendarDays aria-hidden="true" />
                Pick later dates
              </ActionButton>
            </>
          ) : (
            <ActionButton type="button" size="lg" className="flex-1" onClick={focusDates}>
              <CalendarDays aria-hidden="true" />
              Pick dates
            </ActionButton>
          )}
        </StickyActionBar>
      ) : null}
    </form>
  );
}
