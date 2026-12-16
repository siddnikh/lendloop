// Relative imports on purpose: vitest has no "@/" alias, and tests/node/loan-copy.test.ts imports this file.
import { daysBetween, formatDay, plural, todayUtc } from "../../../lib/format";
import { personName } from "../../../lib/people";

type Display = "available" | "requested" | "approved" | "on_loan" | "overdue" | "returned" | "declined" | "cancelled";

export type CopyLoan = {
  note?: string;
  startDate: string;
  endDate: string;
  counterpart: { firstName: string };
  cancelReason?: "borrower" | "owner" | "listing_removed" | "expired";
};

export function overdueDays(endDate: string, today = todayUtc()): number {
  return Math.max(0, daysBetween(endDate, today));
}

export type CountdownTone = "normal" | "soon" | "today" | "overdue";

/**
 * How close the next date on a live loan is: the start date for a booking, the return date once
 * it's out. `label` changes wording with the tone, so the chip never relies on colour alone.
 */
export type Countdown = {
  kind: "start" | "due";
  tone: CountdownTone;
  /** Whole days until the date, or days past it when overdue. 0 means today. */
  days: number;
  label: string;
  /** Unit under the big number on the loan page: "days left", "days to go", "days overdue". */
  unit: string;
  iso: string;
  /** "Starts Fri, 15 Jan", "Due back Sun, 27 Dec" or "Was due back Sun, 13 Dec". */
  dateLine: string;
};

export function loanCountdown(loan: Pick<CopyLoan, "startDate" | "endDate">, display: Display, today = todayUtc()): Countdown | null {
  if (display === "overdue") {
    const days = Math.max(1, overdueDays(loan.endDate, today));
    return {
      kind: "due",
      tone: "overdue",
      days,
      label: `Overdue by ${plural(days, "day")}`,
      unit: days === 1 ? "day overdue" : "days overdue",
      iso: loan.endDate,
      dateLine: `Was due back ${formatDay(loan.endDate, true)}`,
    };
  }
  if (display !== "approved" && display !== "on_loan") return null;
  const kind = display === "approved" ? "start" : "due";
  const iso = kind === "start" ? loan.startDate : loan.endDate;
  const days = Math.max(0, daysBetween(today, iso));
  const tone: CountdownTone = days === 0 ? "today" : days <= 2 ? "soon" : "normal";
  const unit = kind === "start" ? (days === 1 ? "day to go" : "days to go") : days === 1 ? "day left" : "days left";
  let label: string;
  if (kind === "start") label = days === 0 ? "Starts today" : days === 1 ? "Starts tomorrow" : `${plural(days, "day")} to go`;
  else label = days === 0 ? "Due back today" : days === 1 ? "Due back tomorrow" : `${plural(days, "day")} left`;
  const dateLine = `${kind === "start" ? "Starts" : "Due back"} ${formatDay(iso, true)}`;
  return { kind, tone, days, label, unit, iso, dateLine };
}

/** One line telling the borrower what happens next. Null when the status badge already says it all. */
export function borrowerNextStep(loan: CopyLoan, display: Display): string | null {
  const lender = personName(loan.counterpart, "lender");
  const Lender = personName(loan.counterpart, "lender", { capitalize: true });
  switch (display) {
    case "requested":
      return `Waiting for ${lender} to reply`;
    case "approved":
      return `Collect it from ${lender} on ${formatDay(loan.startDate, true)}`;
    case "on_loan":
      return `Bring it back to ${lender} by ${formatDay(loan.endDate, true)}`;
    case "overdue":
      return `Was due back on ${formatDay(loan.endDate, true)}. Please bring it back to ${lender} when you can.`;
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
export function lenderNextStep(loan: CopyLoan, display: Display): string | null {
  const Borrower = personName(loan.counterpart, "borrower", { capitalize: true });
  switch (display) {
    case "approved":
      return `${Borrower} collects it on ${formatDay(loan.startDate, true)}`;
    case "on_loan":
      return `Due back on ${formatDay(loan.endDate, true)}`;
    case "overdue":
      return `Was due back on ${formatDay(loan.endDate, true)}. We’re sending ${personName(loan.counterpart, "borrower")} a friendly reminder each day.`;
    case "cancelled":
      if (loan.cancelReason === "borrower") return `${Borrower} cancelled the request.`;
      if (loan.cancelReason === "expired") return "Expired before you replied.";
      if (loan.cancelReason === "listing_removed") return "Cancelled because the listing was removed.";
      return null;
    default:
      return null;
  }
}

/**
 * The plain next step under the due-date card on the loan page. The app has no messaging or
 * addresses, so this never promises a way to get in touch beyond the request note.
 */
export function dueCardBody(loan: CopyLoan, display: Display, role: LoanRole): string | null {
  if (role === "admin") return null;
  const lender = personName(loan.counterpart, "lender");
  const Lender = personName(loan.counterpart, "lender", { capitalize: true });
  const borrower = personName(loan.counterpart, "borrower");
  const Borrower = personName(loan.counterpart, "borrower", { capitalize: true });
  const start = formatDay(loan.startDate, true);
  const end = formatDay(loan.endDate, true);
  if (display === "approved") {
    if (role === "borrower") {
      const note = loan.note?.trim() ? " Use your request note to agree a time." : "";
      return `${Lender} has said yes. Collect it from ${lender} on ${start} and bring it back by ${end}.${note}`;
    }
    return `You said yes. ${Borrower} collects it on ${start} and brings it back by ${end}. You can still cancel the booking before then.`;
  }
  if (display === "on_loan") {
    return role === "borrower"
      ? `Bring it back to ${lender} by ${end}. ${Lender} marks it returned once it’s home.`
      : `${Borrower} brings it back by ${end}. Mark it returned once it’s home.`;
  }
  if (display === "overdue") {
    return role === "borrower"
      ? `It was due back on ${end}. Please bring it back to ${lender} when you can.`
      : `We send ${borrower} a friendly reminder each day until it’s back. Mark it returned once you have it.`;
  }
  return null;
}

export type ListingStats = { listed: number; freeNow: number; bookedAhead: number; onLoan: number; waiting: number };

/** Every active listing lands in exactly one of free now, booked ahead (free today) or on loan. */
export function listingStats(tools: { availability: string; pendingRequestCount: number }[]): ListingStats {
  return {
    listed: tools.length,
    freeNow: tools.filter((t) => t.availability === "available").length,
    bookedAhead: tools.filter((t) => t.availability === "booked").length,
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
    return ["You ask", `${Lender} approves`, "Collect it", "Bring it back"];
  }
  if (role === "owner") {
    const Borrower = personName(counterpart, "borrower", { capitalize: true });
    return [`${Borrower} asks`, "You approve", `${Borrower} collects it`, "You mark it returned"];
  }
  return ["Borrower asks", "Lender approves", "Borrower collects it", "Lender marks it returned"];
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
