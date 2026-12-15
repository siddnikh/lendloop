import { describe, expect, test } from "vitest";
import {
  borrowerNextStep,
  lenderNextStep,
  lentOutOrder,
  listingStats,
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
    expect(plain(borrowerNextStep(named, "overdue", "2026-12-25"))).toBe("Overdue by 2 days. Please return it to Lena.");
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
      "Overdue by 1 day. The borrower hasn’t brought it back yet.",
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
