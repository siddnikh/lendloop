import { StatusBadge } from "@/components/app/status-badge";
import type { ToolCard } from "@/lib/convex-api";
import { addDaysIso, formatDay } from "@/lib/format";

type Detail = ToolCard["availabilityDetail"];

export function isOut(detail: Detail) {
  return detail.status === "on_loan";
}

/** A sentence for the tool's state, e.g. "Out until 23 Dec. Free again from 24 Dec." */
export function availabilitySentence(detail: Detail): string {
  if (detail.status === "on_loan") {
    return detail.backOn
      ? `Out with a neighbour until ${formatDay(addDaysIso(detail.backOn, -1))}. You can ask for dates from ${formatDay(detail.backOn)}.`
      : "Out with a neighbour and the return date isn’t set yet. Turn on an alert and we’ll tell you when it’s back.";
  }
  if (detail.status === "booked_soon" && detail.bookedFrom) {
    return `Free now. Booked from ${formatDay(detail.bookedFrom)}, so pick dates before then or after that booking.`;
  }
  return "Free now. Pick your dates and ask.";
}

export function AvailabilitySticker({ detail, className }: { detail: Detail; className?: string }) {
  if (detail.status === "on_loan") {
    // backOn is the first free day, so the last day out is the day before it.
    const label = detail.backOn ? `Out until ${formatDay(addDaysIso(detail.backOn, -1))}` : "Out right now";
    return <StatusBadge status="on_loan" label={label} className={className} />;
  }
  if (detail.status === "booked_soon" && detail.bookedFrom) {
    return <StatusBadge status="available" label={`Free · booked from ${formatDay(detail.bookedFrom)}`} className={className} />;
  }
  return <StatusBadge status="available" className={className} />;
}
