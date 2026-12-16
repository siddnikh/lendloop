"use client";

import { Info } from "lucide-react";
import { createContext, use, useState, type ComponentProps, type Ref } from "react";
import type { DateRange as PickerRange } from "react-day-picker";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { BlockedRange } from "@/convex/lib/views";
import {
  blockFor,
  decideRange,
  HELD_KINDS,
  MAX_DAYS_AHEAD,
  MAX_LOAN_DAYS,
  type BlockContext,
  type DayBlock,
  type IsoRange,
} from "@/lib/blocked-dates";
import { addDaysIso, dateToIso, firstBookableIso, formatRange, isoToLocalDate, loanDays, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

type DayContext = { blockOf: (iso: string) => DayBlock | null };

const DayCtx = createContext<DayContext | null>(null);

const BLOCK_STYLE: Record<DayBlock["kind"], string> = {
  past: "opacity-40",
  too_far: "opacity-40",
  too_long: "opacity-40",
  crosses: "opacity-40",
  booked: "bg-muted text-muted-foreground line-through decoration-2",
  out_now: "bg-muted text-muted-foreground line-through decoration-2",
  your_booking: "bg-muted text-muted-foreground line-through decoration-2",
  overdue: "bg-muted text-muted-foreground line-through decoration-2",
  your_request: "bg-status-requested text-status-requested-foreground font-medium",
};

// Blocked days stay real, focusable buttons (a disabled button fires no hover or focus), so each
// one explains itself: a tooltip on hover and focus, and the line under the calendar on tap.
// Selection is refused in `decideRange` instead.
function ExplainingDayButton(props: ComponentProps<typeof CalendarDayButton>) {
  const ctx = use(DayCtx);
  const block = ctx?.blockOf(dateToIso(props.day.date)) ?? null;
  if (!ctx || !block || props.day.outside) return <CalendarDayButton {...props} />;

  const button = (
    <CalendarDayButton
      {...props}
      aria-disabled="true"
      aria-label={`${props["aria-label"] ?? ""}. Unavailable: ${block.message}`}
      data-blocked={block.kind}
      className={cn(
        props.className,
        "cursor-not-allowed hover:bg-transparent",
        BLOCK_STYLE[block.kind],
        HELD_KINDS.includes(block.kind) || block.kind === "your_request" ? "rounded-full hover:bg-muted" : "",
        block.kind === "your_request" && "hover:bg-status-requested",
      )}
    />
  );

  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent side="top" className="max-w-64 text-pretty">
        {block.message}
      </TooltipContent>
    </Tooltip>
  );
}

// The shared Calendar defines its Root inline, which remounts the whole grid on every render
// (losing focus and open tooltips whenever the hint changes). A stable Root avoids that.
function CalendarRoot({ className, rootRef, ...props }: ComponentProps<"div"> & { rootRef?: Ref<HTMLDivElement> }) {
  return <div data-slot="calendar" ref={rootRef} className={className} {...props} />;
}

const CALENDAR_COMPONENTS = { DayButton: ExplainingDayButton, Root: CalendarRoot };

export function BorrowCalendar({
  value,
  onChange,
  blocked,
  ownerName,
  myBooking,
  disabled,
  invalid,
  describedBy,
  id,
}: {
  value: IsoRange | undefined;
  onChange: (range: IsoRange | undefined) => void;
  blocked: BlockedRange[];
  ownerName: string;
  myBooking?: BlockContext["myBooking"];
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  id?: string;
}) {
  // The local date, not UTC: ahead of UTC just after midnight, UTC "today" is the user's yesterday.
  const today = firstBookableIso();
  const [notice, setNotice] = useState<string | null>(null);

  const base = { today, blocked, ownerName, myBooking };
  const pendingStart = value && !value.endDate ? value.startDate : undefined;
  const blockOf = (iso: string) => blockFor(iso, { ...base, pendingStart });

  const selected: PickerRange | undefined = value
    ? { from: isoToLocalDate(value.startDate), to: value.endDate ? isoToLocalDate(value.endDate) : undefined }
    : undefined;

  const summary = value?.endDate
    ? `${formatRange(value.startDate, value.endDate, true)} · ${plural(loanDays(value.startDate, value.endDate), "day")}`
    : value
      ? `From ${formatRange(value.startDate, value.startDate, true)}. Now tap the day you’ll bring it back.`
      : "Tap the day you’d collect it, then the day you’d bring it back.";

  const message = notice;

  return (
    <div className="space-y-3">
      <fieldset
        id={id}
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className={cn(
          "flex justify-center rounded-2xl bg-background p-1 ring-1 ring-border transition-shadow duration-150",
          invalid && "ring-2 ring-destructive/60",
          disabled && "opacity-60",
        )}
      >
        <legend className="sr-only">Pick your dates</legend>
        <DayCtx value={{ blockOf }}>
          <Calendar
            mode="range"
            numberOfMonths={1}
            defaultMonth={selected?.from ?? isoToLocalDate(today)}
            startMonth={isoToLocalDate(today)}
            endMonth={isoToLocalDate(addDaysIso(today, MAX_DAYS_AHEAD + MAX_LOAN_DAYS))}
            selected={selected}
            onSelect={(_, trigger) => {
              const decision = decideRange(value, dateToIso(trigger), base);
              setNotice(decision.notice);
              if (decision.range !== value) onChange(decision.range);
            }}
            components={CALENDAR_COMPONENTS}
            className="[--cell-size:--spacing(10)] sm:[--cell-size:--spacing(10)]"
          />
        </DayCtx>
      </fieldset>

      <div aria-live="polite" className="min-h-11 px-1">
        {message ? (
          <p className="flex gap-2 rounded-xl bg-status-requested px-3 py-2 text-sm text-status-requested-foreground text-pretty">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{message}</span>
          </p>
        ) : (
          <p className="py-2 text-sm font-medium tabular-nums">{summary}</p>
        )}
      </div>

      <ul aria-label="What the colours mean" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-xs text-muted-foreground">
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-flex size-5 items-center justify-center rounded-full ring-1 ring-border text-[0.625rem] text-foreground">
            8
          </span>
          Free
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-flex size-5 items-center justify-center rounded-full bg-muted text-[0.625rem] line-through decoration-2">
            8
          </span>
          Booked
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-flex size-5 items-center justify-center rounded-full bg-status-requested text-[0.625rem] text-status-requested-foreground">
            8
          </span>
          Your request
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-link" />
          Today
        </li>
        <li>Up to {MAX_LOAN_DAYS}&nbsp;days. Hover or tap a greyed day to see why.</li>
      </ul>
    </div>
  );
}
