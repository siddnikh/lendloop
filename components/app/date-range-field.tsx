"use client";

import { CalendarDays } from "lucide-react";
import { useState } from "react";
import type { DateRange as PickerRange, Matcher } from "react-day-picker";
import { ActionButton } from "@/components/app/action-button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { DateRange } from "@/lib/convex-api";
import { addDaysIso, dateToIso, firstBookableIso, formatRange, isoToLocalDate, loanDays, plural } from "@/lib/format";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";

export const MAX_LOAN_DAYS = 14;
export const MAX_DAYS_AHEAD = 60;

export type IsoRange = { startDate: string; endDate?: string };

function toPicker(range: IsoRange | undefined): PickerRange | undefined {
  if (!range) return undefined;
  return { from: isoToLocalDate(range.startDate), to: range.endDate ? isoToLocalDate(range.endDate) : undefined };
}

export function DateRangeField({
  id,
  value,
  onChange,
  booked,
  invalid,
  describedBy,
  disabled,
}: {
  id: string;
  value: IsoRange | undefined;
  onChange: (range: IsoRange | undefined) => void;
  booked: DateRange[];
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const desktop = useMediaQuery("(min-width: 768px)", true);
  // The local date, not UTC: ahead of UTC just after midnight, UTC "today" is the user's yesterday.
  const today = firstBookableIso();

  const disabledDays: Matcher[] = [
    { before: isoToLocalDate(today) },
    { after: isoToLocalDate(addDaysIso(today, MAX_DAYS_AHEAD)) },
    ...booked.map((r) => ({ from: isoToLocalDate(r.startDate), to: isoToLocalDate(r.endDate) })),
  ];
  if (value && !value.endDate) {
    disabledDays.push({ after: isoToLocalDate(addDaysIso(value.startDate, MAX_LOAN_DAYS - 1)) });
  }

  const label =
    value?.endDate !== undefined
      ? `${formatRange(value.startDate, value.endDate, true)} · ${plural(loanDays(value.startDate, value.endDate), "day")}`
      : value
        ? `${formatRange(value.startDate, value.startDate, true)} · now pick a return day`
        : "Pick dates";

  const summary =
    value?.endDate !== undefined
      ? label
      : value
        ? `From ${formatRange(value.startDate, value.startDate, true)}. Now pick the return day.`
        : "Pick the day you’d collect it.";

  const footer = (
    <div className="space-y-2 px-2 pt-1 pb-1">
      <p aria-live="polite" className="text-sm font-medium tabular-nums">
        {summary}
      </p>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-link" />
          Today
        </span>
        <span>Greyed out: booked or unavailable</span>
        <span>Up to {MAX_LOAN_DAYS}&nbsp;days</span>
      </p>
    </div>
  );

  const calendar = (
    <Calendar
      mode="range"
      numberOfMonths={desktop ? 2 : 1}
      defaultMonth={value ? isoToLocalDate(value.startDate) : isoToLocalDate(today)}
      selected={toPicker(value)}
      onSelect={(range) => {
        if (!range?.from) return onChange(undefined);
        const startDate = dateToIso(range.from);
        const endDate = range.to ? dateToIso(range.to) : undefined;
        onChange({ startDate, endDate });
        if (endDate && endDate !== startDate && desktop) setOpen(false);
      }}
      disabled={disabledDays}
      excludeDisabled
      resetOnSelect
      className="[--cell-size:--spacing(10)] md:[--cell-size:--spacing(9)]"
    />
  );

  const trigger = (
    <ActionButton
      id={id}
      type="button"
      variant="outline"
      size="lg"
      disabled={disabled}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={cn("w-full justify-start font-normal tabular-nums", !value && "text-muted-foreground")}
    >
      <CalendarDays aria-hidden="true" />
      {label}
    </ActionButton>
  );

  if (desktop) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={trigger} />
        <PopoverContent align="start" className="w-auto gap-1 p-2">
          {calendar}
          {footer}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={trigger} />
      <SheetContent side="bottom" className="overscroll-contain pb-safe">
        <SheetHeader>
          <SheetTitle>When do you need it?</SheetTitle>
          <SheetDescription>Loans can be up to {MAX_LOAN_DAYS}&nbsp;days. Greyed-out days are already booked.</SheetDescription>
        </SheetHeader>
        <div className="flex justify-center px-2">{calendar}</div>
        <div className="px-4">{footer}</div>
        <div className="px-4 pb-4">
          <ActionButton size="lg" className="w-full" disabled={!value?.endDate} onClick={() => setOpen(false)}>
            {value?.endDate ? "Use these dates" : "Pick a return day"}
          </ActionButton>
        </div>
      </SheetContent>
    </Sheet>
  );
}
