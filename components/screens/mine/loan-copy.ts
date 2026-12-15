// Relative imports on purpose: vitest has no "@/" alias, and tests/node/loan-copy.test.ts imports this file.
import { daysBetween, formatDay, plural, todayUtc } from "../../../lib/format";
import { personName } from "../../../lib/people";

type Display = "available" | "requested" | "approved" | "on_loan" | "overdue" | "returned" | "declined" | "cancelled";

export type CopyLoan = {
  startDate: string;
  endDate: string;
  counterpart: { firstName: string };
  cancelReason?: "borrower" | "owner" | "listing_removed" | "expired";
};

function inDays(fromIso: string, toIso: string): string {
  const n = daysBetween(fromIso, toIso);
  if (n <= 0) return "today";
  if (n === 1) return "tomorrow";
  return `in ${plural(n, "day")}`;
}

export function overdueDays(endDate: string, today = todayUtc()): number {
  return Math.max(0, daysBetween(endDate, today));
}

/** One line telling the borrower what happens next. Null when the status badge already says it all. */
export function borrowerNextStep(loan: CopyLoan, display: Display, today = todayUtc()): string | null {
  const lender = personName(loan.counterpart, "lender");
  const Lender = personName(loan.counterpart, "lender", { capitalize: true });
  switch (display) {
    case "requested":
      return `Waiting for ${lender} to reply`;
    case "approved":
      return `Pick it up from ${lender} on ${formatDay(loan.startDate, true)}`;
    case "on_loan":
      return `Due back to ${lender} on ${formatDay(loan.endDate, true)}, ${inDays(today, loan.endDate)}`;
    case "overdue":
      return `Overdue by ${plural(overdueDays(loan.endDate, today), "day")}. Please return it to ${lender}.`;
    case "declined":
      return `${Lender} couldn’t lend it this time.`;
    case "cancelled":
      if (loan.cancelReason === "owner") return `${Lender} cancelled the booking.`;
      if (loan.cancelReason === "listing_removed") return "Cancelled because the listing was removed.";
      if (loan.cancelReason === "expired") return `Expired. ${Lender} didn’t reply before the start date.`;
      return null;
    default:
      return null;
  }
}

/** One line telling the lender what happens next. */
export function lenderNextStep(loan: CopyLoan, display: Display, today = todayUtc()): string | null {
  const Borrower = personName(loan.counterpart, "borrower", { capitalize: true });
  switch (display) {
    case "approved":
      return `${Borrower} picks it up on ${formatDay(loan.startDate, true)}, ${inDays(today, loan.startDate)}`;
    case "on_loan":
      return `Due back on ${formatDay(loan.endDate, true)}, ${inDays(today, loan.endDate)}`;
    case "overdue":
      return `Overdue by ${plural(overdueDays(loan.endDate, today), "day")}. ${Borrower} hasn’t brought it back yet.`;
    case "cancelled":
      if (loan.cancelReason === "borrower") return `${Borrower} cancelled the request.`;
      if (loan.cancelReason === "expired") return "Expired before you replied.";
      if (loan.cancelReason === "listing_removed") return "Cancelled because the listing was removed.";
      return null;
    default:
      return null;
  }
}

export type ListingStats = { listed: number; onLoan: number; waiting: number };

export function listingStats(tools: { availability: string; pendingRequestCount: number }[]): ListingStats {
  return {
    listed: tools.length,
    onLoan: tools.filter((t) => t.availability === "on_loan").length,
    waiting: tools.reduce((sum, t) => sum + t.pendingRequestCount, 0),
  };
}

/** Lent Out tab order: overdue first, then the soonest start date. */
export function lentOutOrder<T extends { startDate: string }>(loans: T[], isOverdue: (loan: T) => boolean): T[] {
  return [...loans].sort((a, b) => {
    const rank = Number(!isOverdue(a)) - Number(!isOverdue(b));
    return rank !== 0 ? rank : a.startDate.localeCompare(b.startDate);
  });
}

/** Reads the borrower's message off an incoming loan whether or not LoanView declares `note` yet. */
export function noteOf(loan: object): string | undefined {
  if (!("note" in loan)) return undefined;
  const note = loan.note;
  return typeof note === "string" && note.trim() ? note : undefined;
}
