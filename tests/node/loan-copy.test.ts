import { describe, expect, test } from "vitest";
import {
  borrowerNextStep,
  dueCardBody,
  FRESH_REQUEST_MS,
  isFreshRequest,
  journeyHints,
  lenderNextStep,
  lentOutOrder,
  listingStats,
  loanCountdown,
  loanStatusCopy,
  noteOf,
} from "../../components/screens/mine/loan-copy";

// plural() joins counts and units with a non-breaking space.
const plain = (s: string | null) => s?.replaceAll("\u00a0", " ") ?? null;

const base = { startDate: "2026-12-20", endDate: "2026-12-23" };
const named = { ...base, counterpart: { firstName: "Lena" } };
const unnamed = { ...base, counterpart: { firstName: "Neighbour" } };

describe("borrowerNextStep", () => {
  test("uses the lender's name", () => {
    expect(plain(borrowerNextStep(named, "requested"))).toBe("Waiting for Lena to reply");
  });

  test("never says Neighbour when the name is the fallback", () => {
    expect(plain(borrowerNextStep(unnamed, "requested"))).toBe("Waiting for the lender to reply");
    for (const d of ["approved", "on_loan", "overdue", "declined"] as const) {
      expect(plain(borrowerNextStep(unnamed, d))).not.toMatch(/Neighbour/);
    }
    expect(plain(borrowerNextStep(unnamed, "declined"))).toMatch(/^The lender couldn’t/);
  });

  test("states the return date plainly when overdue", () => {
    expect(plain(borrowerNextStep(named, "overdue"))).toMatch(/^Was due back on .+\. Please bring it back to Lena when you can\.$/);
  });

  test("says collect, never pop round", () => {
    expect(plain(borrowerNextStep(named, "approved"))).toMatch(/^Collect it from Lena on .+$/);
    expect(plain(borrowerNextStep(named, "on_loan"))).toMatch(/^Bring it back to Lena by .+$/);
  });

  test("drops text that only repeats the status", () => {
    expect(plain(borrowerNextStep(named, "returned"))).toBeNull();
    expect(plain(borrowerNextStep({ ...named, cancelReason: "borrower" }, "cancelled"))).toBeNull();
    expect(plain(borrowerNextStep(named, "cancelled"))).toBeNull();
  });

  test("keeps cancellations that add context", () => {
    expect(plain(borrowerNextStep({ ...named, cancelReason: "owner" }, "cancelled"))).toBe("Lena cancelled the booking.");
  });
});

describe("lenderNextStep", () => {
  test("falls back to the borrower role phrase", () => {
    expect(plain(lenderNextStep(unnamed, "approved"))).toMatch(/^The borrower collects it on .+$/);
    expect(plain(lenderNextStep(unnamed, "overdue"))).toMatch(
      /^Was due back on .+\. We’re sending the borrower a friendly reminder each day\.$/,
    );
  });
});

test("listingStats splits tools by state and sums waiting requests", () => {
  const stats = listingStats([
    { availability: "on_loan", pendingRequestCount: 0 },
    { availability: "available", pendingRequestCount: 2 },
    { availability: "booked", pendingRequestCount: 1 },
    { availability: "available", pendingRequestCount: 0 },
  ]);
  expect(stats).toEqual({ listed: 4, freeNow: 2, bookedAhead: 1, onLoan: 1, waiting: 3 });
  expect(stats.freeNow + stats.bookedAhead + stats.onLoan).toBe(stats.listed);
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
    expect(journeyHints("borrower", { firstName: "Arjun" })).toEqual(["You ask", "Arjun approves", "Collect it", "Bring it back"]);
  });

  test("speaks to the owner and names the borrower", () => {
    expect(journeyHints("owner", { firstName: "Maya" })).toEqual([
      "Maya asks",
      "You approve",
      "Maya collects it",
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

describe("loanCountdown", () => {
  const loan = { startDate: "2026-12-20", endDate: "2026-12-27" };

  test("counts down to the start of a booking", () => {
    expect(loanCountdown(loan, "approved", "2026-12-10")).toMatchObject({ kind: "start", tone: "normal", days: 10, unit: "days to go" });
    expect(plain(loanCountdown(loan, "approved", "2026-12-10")!.label)).toBe("10 days to go");
    expect(loanCountdown(loan, "approved", "2026-12-18")).toMatchObject({ tone: "soon", days: 2 });
    expect(loanCountdown(loan, "approved", "2026-12-19")).toMatchObject({ tone: "soon", label: "Starts tomorrow", unit: "day to go" });
    expect(loanCountdown(loan, "approved", "2026-12-20")).toMatchObject({ tone: "today", days: 0, label: "Starts today" });
    expect(loanCountdown(loan, "approved", "2026-12-10")!.dateLine).toMatch(/^Starts /);
  });

  test("shifts tone as the return date gets close", () => {
    expect(loanCountdown(loan, "on_loan", "2026-12-21")).toMatchObject({ kind: "due", tone: "normal", days: 6, unit: "days left" });
    expect(plain(loanCountdown(loan, "on_loan", "2026-12-21")!.label)).toBe("6 days left");
    expect(plain(loanCountdown(loan, "on_loan", "2026-12-25")!.label)).toBe("2 days left");
    expect(loanCountdown(loan, "on_loan", "2026-12-25")!.tone).toBe("soon");
    expect(loanCountdown(loan, "on_loan", "2026-12-26")).toMatchObject({ tone: "soon", label: "Due back tomorrow", unit: "day left" });
    expect(loanCountdown(loan, "on_loan", "2026-12-27")).toMatchObject({ tone: "today", days: 0, label: "Due back today" });
    expect(loanCountdown(loan, "on_loan", "2026-12-21")!.dateLine).toMatch(/^Due back /);
  });

  test("says overdue in words, not just colour", () => {
    const c = loanCountdown(loan, "overdue", "2026-12-29")!;
    expect(c).toMatchObject({ tone: "overdue", days: 2, unit: "days overdue" });
    expect(plain(c.label)).toBe("Overdue by 2 days");
    expect(c.dateLine).toMatch(/^Was due back /);
    expect(loanCountdown(loan, "overdue", "2026-12-28")!.unit).toBe("day overdue");
  });

  test("is empty for states without a date to wait for", () => {
    for (const d of ["requested", "returned", "declined", "cancelled"] as const) {
      expect(loanCountdown(loan, d, "2026-12-21")).toBeNull();
    }
  });
});

describe("dueCardBody", () => {
  test("tells the borrower plainly how pickup works, without pop round or promised messaging", () => {
    const body = plain(dueCardBody({ ...named, note: "Friday evening?" }, "approved", "borrower"))!;
    expect(body).toMatch(/^Lena has said yes\. Collect it from Lena on .+ and bring it back by .+\. Use your request note to agree a time\.$/);
    expect(plain(dueCardBody(named, "approved", "borrower"))).not.toMatch(/request note/);
  });

  test("never says pop round or Neighbour", () => {
    for (const d of ["approved", "on_loan", "overdue"] as const) {
      for (const role of ["borrower", "owner"] as const) {
        const body = dueCardBody(unnamed, d, role) ?? "";
        expect(body).not.toMatch(/pop round|Neighbour|message/i);
        expect(body.length).toBeGreaterThan(0);
      }
    }
    expect(dueCardBody(named, "on_loan", "admin")).toBeNull();
  });
});
