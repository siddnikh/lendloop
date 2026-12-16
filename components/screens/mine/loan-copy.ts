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
      return `Was due back ${plural(overdueDays(loan.endDate, today), "day")} ago. Please drop it back to ${lender} when you can.`;
    case "declined":
      return `${Lender} couldn’t lend it this time.`;
    case "cancelled":
      if (loan.cancelReason === "owner") return `${Lender} cancelled the booking.`;
      if (loan.cancelReason === "listing_removed") return "Cancelled because the listing was removed.";
      if (loan.cancelReason === "expired") return "This request closed because the start date passed without a reply.";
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
      return `${plural(overdueDays(loan.endDate, today), "day")} past the return date. We’re sending ${personName(loan.counterpart, "borrower")} a friendly reminder each day.`;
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

/** Lent out tab order: overdue first, then the soonest start date. */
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

export type LoanRole = "owner" | "borrower" | "admin";

/** A short "what happens here" line for each journey step: Requested, Approved, With borrower, Returned. */
export function journeyHints(role: LoanRole, counterpart: { firstName: string }): readonly [string, string, string, string] {
  if (role === "borrower") {
    const Lender = personName(counterpart, "lender", { capitalize: true });
    return ["You ask", `${Lender} approves`, "Pick it up", "Bring it back"];
  }
  if (role === "owner") {
    const Borrower = personName(counterpart, "borrower", { capitalize: true });
    return [`${Borrower} asks`, "You approve", `${Borrower} picks it up`, "You mark it returned"];
  }
  return ["Borrower asks", "Lender approves", "Borrower picks it up", "Lender marks it returned"];
}

// Long enough to cover sending the request and opening it from the tool page, short enough that a
// request from yesterday reads as "waiting" rather than "just sent".
export const FRESH_REQUEST_MS = 15 * 60 * 1000;

// requestedAt comes from the server clock and now from the device, so a device running behind the
// server sees a negative age for a request it just sent. That still counts as fresh.
export function isFreshRequest(requestedAt: number, now = Date.now()): boolean {
  const age = now - requestedAt;
  return age > -FRESH_REQUEST_MS && age < FRESH_REQUEST_MS;
}

export function requestSentCopy(counterpart: { firstName: string }): { title: string; body: string } {
  return {
    title: `Request sent to ${personName(counterpart, "lender")}`,
    body: `${personName(counterpart, "lender", { capitalize: true })} gets a ping now. You’ll see the answer here and in Borrowing.`,
  };
}

export type StatusTone = "success" | "requested" | "returned" | "ended";

export type StatusCopy = { tone: StatusTone; title: string; body: string };

/**
 * Headline for the loan page's status panel, for the states the due-date card doesn't cover.
 * Null for approved, on loan and overdue, which the due-date card explains.
 */
export function loanStatusCopy(
  loan: CopyLoan & { requestedAt: number },
  display: Display,
  role: LoanRole,
  now = Date.now(),
): StatusCopy | null {
  const lender = personName(loan.counterpart, "lender");
  const Lender = personName(loan.counterpart, "lender", { capitalize: true });
  const borrower = personName(loan.counterpart, "borrower");
  const Borrower = personName(loan.counterpart, "borrower", { capitalize: true });
  switch (display) {
    case "requested":
      if (role === "borrower") {
        return isFreshRequest(loan.requestedAt, now)
          ? { tone: "success", ...requestSentCopy(loan.counterpart) }
          : {
              tone: "requested",
              title: `Waiting for ${lender} to reply`,
              body: `${Lender} can approve or decline. You can cancel any time before then.`,
            };
      }
      if (role === "owner") {
        return {
          tone: "requested",
          title: `${Borrower} wants to borrow it`,
          body: `Approve or decline below. ${Borrower} hears back either way.`,
        };
      }
      return { tone: "requested", title: "Waiting for the lender to reply", body: "The lender can approve or decline." };
    case "returned":
      return {
        tone: "returned",
        title: "Back home. Loop closed.",
        body:
          role === "owner"
            ? `Thanks for lending it to ${borrower}.`
            : role === "borrower"
              ? `Thanks for bringing it back to ${lender}.`
              : "The lender marked it returned.",
      };
    case "declined":
      return role === "owner"
        ? { tone: "ended", title: "You declined this request", body: `${Borrower} has been told.` }
        : {
            tone: "ended",
            title: role === "borrower" ? `${Lender} couldn’t lend it this time` : "The lender declined this request",
            body: role === "borrower" ? "Another neighbour may have something similar." : "Nothing more happens on this loan.",
          };
    case "cancelled": {
      const line = role === "owner" ? lenderNextStep(loan, display) : role === "borrower" ? borrowerNextStep(loan, display) : null;
      const fallback =
        role === "borrower" && loan.cancelReason === "borrower"
          ? "You cancelled this request"
          : role === "owner" && loan.cancelReason === "owner"
            ? "You cancelled the booking"
            : "This request was cancelled";
      return { tone: "ended", title: line?.replace(/\.$/, "") ?? fallback, body: "Nothing more happens on this loan." };
    }
    default:
      return null;
  }
}
