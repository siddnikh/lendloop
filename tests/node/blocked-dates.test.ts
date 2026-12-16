import { describe, expect, test } from "vitest";
import { blockFor, decideRange, type BlockContext } from "../../lib/blocked-dates";

const ctx: BlockContext = {
  today: "2026-12-16",
  ownerName: "Maya",
  blocked: [
    { start: "2026-12-20", end: "2026-12-23", reason: "booked" },
    { start: "2027-01-05", end: "2027-01-06", reason: "your_request" },
  ],
};

describe("blockFor", () => {
  test("past days", () => {
    expect(blockFor("2026-12-15", ctx)?.kind).toBe("past");
  });

  test("free days are not blocked", () => {
    expect(blockFor("2026-12-16", ctx)).toBeNull();
    expect(blockFor("2026-12-24", ctx)).toBeNull();
  });

  test("a future booking says who can free it", () => {
    const block = blockFor("2026-12-21", ctx)!;
    expect(block.kind).toBe("booked");
    expect(block.message).toContain("cancelled");
  });

  test("a booking that has started says when it is back", () => {
    const block = blockFor("2026-12-17", { ...ctx, blocked: [{ start: "2026-12-16", end: "2026-12-18", reason: "booked" }] })!;
    expect(block.kind).toBe("out_now");
  });

  test("the viewer's own booking is described as theirs", () => {
    const block = blockFor("2026-12-21", { ...ctx, myBooking: { startDate: "2026-12-20", endDate: "2026-12-23" } })!;
    expect(block.kind).toBe("your_booking");
  });

  test("overdue and own requests", () => {
    expect(blockFor("2026-12-16", { ...ctx, blocked: [{ start: "2026-12-16", end: "2026-12-16", reason: "overdue" }] })?.kind).toBe("overdue");
    expect(blockFor("2027-01-05", ctx)?.kind).toBe("your_request");
  });

  test("starts more than 60 days ahead are blocked", () => {
    expect(blockFor("2027-02-14", ctx)).toBeNull();
    expect(blockFor("2027-02-15", ctx)?.kind).toBe("too_far");
  });

  test("with a start picked, return days past 14 days or across a booking are blocked", () => {
    const picking = { ...ctx, pendingStart: "2026-12-24" };
    expect(blockFor("2027-01-04", picking)).toBeNull();
    expect(blockFor("2027-01-05", picking)?.kind).toBe("your_request");
    const early = { ...ctx, pendingStart: "2026-12-17" };
    expect(blockFor("2026-12-19", early)).toBeNull();
    expect(blockFor("2026-12-26", early)?.kind).toBe("crosses");
    const late = { ...ctx, blocked: [], pendingStart: "2026-12-24" };
    expect(blockFor("2027-01-06", late)).toBeNull();
    expect(blockFor("2027-01-07", late)?.kind).toBe("too_long");
  });
});

describe("decideRange", () => {
  test("first click starts, second click ends", () => {
    const first = decideRange(undefined, "2026-12-17", ctx);
    expect(first).toEqual({ range: { startDate: "2026-12-17" }, notice: null });
    const second = decideRange(first.range, "2026-12-19", ctx);
    expect(second).toEqual({ range: { startDate: "2026-12-17", endDate: "2026-12-19" }, notice: null });
  });

  test("a single-day loan is allowed", () => {
    expect(decideRange({ startDate: "2026-12-17" }, "2026-12-17", ctx).range).toEqual({
      startDate: "2026-12-17",
      endDate: "2026-12-17",
    });
  });

  test("clicking before the start moves the start", () => {
    expect(decideRange({ startDate: "2026-12-18" }, "2026-12-17", ctx).range).toEqual({ startDate: "2026-12-17" });
  });

  test("a blocked day keeps the selection and explains why", () => {
    const prev = { startDate: "2026-12-17", endDate: "2026-12-18" };
    const decision = decideRange(prev, "2026-12-21", ctx);
    expect(decision.range).toBe(prev);
    expect(decision.notice).toContain("Booked by another neighbour");
  });

  test("a return day across a booking starts a new booking from that day", () => {
    const decision = decideRange({ startDate: "2026-12-17" }, "2026-12-26", ctx);
    expect(decision.range).toEqual({ startDate: "2026-12-26" });
    expect(decision.notice).toContain("can’t run through");
  });

  test("a complete range restarts on the next click", () => {
    expect(decideRange({ startDate: "2026-12-17", endDate: "2026-12-18" }, "2026-12-26", ctx).range).toEqual({
      startDate: "2026-12-26",
    });
  });
});
