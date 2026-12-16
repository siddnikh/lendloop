import { describe, expect, test } from "vitest";
import {
  borrowerNextStep,
  FRESH_REQUEST_MS,
  isFreshRequest,
  journeyHints,
  lenderNextStep,
  lentOutOrder,
  listingStats,
  loanStatusCopy,
  noteOf,
} from "../../components/screens/mine/loan-copy";

// plural() joins counts and units with a non-breaking space.
const plain = (s: string | null) => s?.replaceAll("\u00a0", " ") ?? null;

const base = { startDate: "2026-12-20", endDate: "2026-12-23" };
const named = { ...base, counterpart: { firstName: "Lena" } };
const unnamed = { ...base, counterpart: { firstName: "Neighbour" } };
const today = "2026-12-16";

describe("borrowerNextStep", () => {
  test("uses the lender's name", () => {
    expect(plain(borrowerNextStep(named, "requested", today))).toBe("Waiting for Lena to reply");
  });

  test("never says Neighbour when the name is the fallback", () => {
    expect(plain(borrowerNextStep(unnamed, "requested", today))).toBe("Waiting for the lender to reply");
    for (const d of ["approved", "on_loan", "overdue", "declined"] as const) {
      expect(plain(borrowerNextStep(unnamed, d, today))).not.toMatch(/Neighbour/);
    }
    expect(plain(borrowerNextStep(unnamed, "declined", today))).toMatch(/^The lender couldn’t/);
  });

  test("counts overdue days", () => {
    expect(plain(borrowerNextStep(named, "overdue", "2026-12-25"))).toBe("Was due back 2 days ago. Please drop it back to Lena when you can.");
  });

  test("drops text that only repeats the status", () => {
    expect(plain(borrowerNextStep(named, "returned", today))).toBeNull();
    expect(plain(borrowerNextStep({ ...named, cancelReason: "borrower" }, "cancelled", today))).toBeNull();
    expect(plain(borrowerNextStep(named, "cancelled", today))).toBeNull();
  });

  test("keeps cancellations that add context", () => {
    expect(plain(borrowerNextStep({ ...named, cancelReason: "owner" }, "cancelled", today))).toBe("Lena cancelled the booking.");
  });
});

describe("lenderNextStep", () => {
  test("falls back to the borrower role phrase", () => {
    expect(plain(lenderNextStep(unnamed, "approved", today))).toMatch(/^The borrower picks it up on .+, in 4 days$/);
    expect(plain(lenderNextStep(unnamed, "overdue", "2026-12-24"))).toBe(
      "1 day past the return date. We’re sending the borrower a friendly reminder each day.",
    );
  });
});

test("listingStats sums waiting requests and on-loan tools", () => {
  expect(
    listingStats([
      { availability: "on_loan", pendingRequestCount: 0 },
      { availability: "available", pendingRequestCount: 2 },
      { availability: "booked", pendingRequestCount: 1 },
    ]),
  ).toEqual({ listed: 3, onLoan: 1, waiting: 3 });
});

test("lentOutOrder puts overdue first, then the soonest start", () => {
  const loans = [
    { id: "a", startDate: "2026-12-20", overdue: false },
    { id: "b", startDate: "2026-12-10", overdue: true },
    { id: "c", startDate: "2026-12-12", overdue: false },
  ];
  expect(lentOutOrder(loans, (l) => l.overdue).map((l) => l.id)).toEqual(["b", "c", "a"]);
});

test("noteOf reads a note only when it is a non-empty string", () => {
  expect(noteOf({ id: 1 })).toBeUndefined();
  expect(noteOf({ note: "  " })).toBeUndefined();
  expect(noteOf({ note: 4 })).toBeUndefined();
  expect(noteOf({ note: "Need it for the gutters" })).toBe("Need it for the gutters");
});

describe("journeyHints", () => {
  test("names the lender for a borrower", () => {
    expect(journeyHints("borrower", { firstName: "Arjun" })).toEqual(["You ask", "Arjun approves", "Pick it up", "Bring it back"]);
  });

  test("speaks to the owner and names the borrower", () => {
    expect(journeyHints("owner", { firstName: "Maya" })).toEqual([
      "Maya asks",
      "You approve",
      "Maya picks it up",
      "You mark it returned",
    ]);
  });

  test("never says Neighbour when the name is the fallback", () => {
    for (const role of ["borrower", "owner", "admin"] as const) {
      expect(journeyHints(role, { firstName: "Neighbour" }).join(" ")).not.toMatch(/Neighbour/);
    }
    expect(journeyHints("borrower", { firstName: "Neighbour" })[1]).toBe("The lender approves");
  });
});

describe("isFreshRequest", () => {
  const sent = 1_000_000;
  test("is fresh right after sending and stale after the window", () => {
    expect(isFreshRequest(sent, sent + 1000)).toBe(true);
    expect(isFreshRequest(sent, sent + FRESH_REQUEST_MS)).toBe(false);
  });

  test("still counts as fresh when the device clock runs behind the server", () => {
    expect(isFreshRequest(sent, sent - 90_000)).toBe(true);
    expect(isFreshRequest(sent, sent - FRESH_REQUEST_MS)).toBe(false);
  });
});

describe("loanStatusCopy", () => {
  const sent = 1_000_000;
  const loan = { ...named, requestedAt: sent };

  test("celebrates a request the borrower just sent", () => {
    expect(loanStatusCopy(loan, "requested", "borrower", sent + 60_000)).toEqual({
      tone: "success",
      title: "Request sent to Lena",
      body: "Lena gets a ping now. You’ll see the answer here and in Borrowing.",
    });
  });

  test("settles into waiting once the request is old", () => {
    const copy = loanStatusCopy(loan, "requested", "borrower", sent + FRESH_REQUEST_MS + 1);
    expect(copy?.tone).toBe("requested");
    expect(copy?.title).toBe("Waiting for Lena to reply");
  });

  test("asks the owner to decide", () => {
    expect(loanStatusCopy(loan, "requested", "owner", sent)?.title).toBe("Lena wants to borrow it");
  });

  test("leaves approved, on loan and overdue to the due-date card", () => {
    for (const d of ["approved", "on_loan", "overdue"] as const) {
      expect(loanStatusCopy(loan, d, "borrower", sent)).toBeNull();
    }
  });

  test("closes the loop on return for each role", () => {
    expect(loanStatusCopy(loan, "returned", "owner", sent)).toMatchObject({ tone: "returned", body: "Thanks for lending it to Lena." });
    expect(loanStatusCopy(loan, "returned", "borrower", sent)?.body).toBe("Thanks for bringing it back to Lena.");
  });

  test("explains declines and cancellations without trailing periods in the title", () => {
    expect(loanStatusCopy(loan, "declined", "borrower", sent)?.title).toBe("Lena couldn’t lend it this time");
    expect(loanStatusCopy({ ...loan, cancelReason: "borrower" }, "cancelled", "borrower", sent)?.title).toBe(
      "You cancelled this request",
    );
    expect(loanStatusCopy({ ...loan, cancelReason: "owner" }, "cancelled", "owner", sent)?.title).toBe("You cancelled the booking");
    expect(loanStatusCopy({ ...loan, cancelReason: "owner" }, "cancelled", "borrower", sent)?.title).toBe(
      "Lena cancelled the booking",
    );
  });

  test("never says Neighbour when the name is the fallback", () => {
    const anon = { ...unnamed, requestedAt: sent };
    for (const d of ["requested", "returned", "declined", "cancelled"] as const) {
      for (const role of ["borrower", "owner", "admin"] as const) {
        const copy = loanStatusCopy(anon, d, role, sent);
        expect(`${copy?.title} ${copy?.body}`).not.toMatch(/Neighbour/);
      }
    }
  });
});
