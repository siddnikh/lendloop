import type { BlockedRange } from "../convex/lib/views";
import { addDaysIso, formatDay, formatRange } from "./format";

export const MAX_LOAN_DAYS = 14;
export const MAX_DAYS_AHEAD = 60;

export type IsoRange = { startDate: string; endDate?: string };

export type DayBlockKind =
  | "past"
  | "too_far"
  | "booked"
  | "out_now"
  | "your_booking"
  | "overdue"
  | "your_request"
  | "too_long"
  | "crosses";

export type DayBlock = { kind: DayBlockKind; message: string };

export type BlockContext = {
  /** The first day a loan may start (YYYY-MM-DD). */
  today: string;
  blocked: BlockedRange[];
  /** The start day already picked while the return day is still open. */
  pendingStart?: string;
  /** "Maya", or "the lender" when the owner has no real name. */
  ownerName: string;
  /** The viewer's own approved booking, so it isn't described as someone else's. */
  myBooking?: { startDate: string; endDate: string } | null;
};

/** Days a booking or request already holds; "soft" blocks only apply to the range being picked. */
export const HELD_KINDS: DayBlockKind[] = ["booked", "out_now", "your_booking", "overdue"];

function heldMessage(range: BlockedRange, ctx: BlockContext): DayBlock {
  const span = formatRange(range.start, range.end);
  if (range.reason === "your_request") {
    return { kind: "your_request", message: `You already asked for these dates (${span}). Waiting for ${ctx.ownerName} to reply.` };
  }
  if (range.reason === "overdue") {
    return {
      kind: "overdue",
      message: "Still out with a neighbour. It frees up once the owner marks it returned. You can still ask for later dates.",
    };
  }
  const mine = ctx.myBooking && ctx.myBooking.startDate <= range.end && ctx.myBooking.endDate >= range.start;
  if (mine) return { kind: "your_booking", message: `You’ve already booked it for ${span}.` };
  if (range.start <= ctx.today) {
    return {
      kind: "out_now",
      message: `Out with another neighbour until ${formatDay(range.end)}. Free again from ${formatDay(addDaysIso(range.end, 1))}.`,
    };
  }
  return {
    kind: "booked",
    message: `Booked by another neighbour ${span}. It frees up only if that booking is cancelled (the owner or borrower can cancel before it starts).`,
  };
}

/** Why a day can't be picked right now, or null when it can. */
export function blockFor(iso: string, ctx: BlockContext): DayBlock | null {
  if (iso < ctx.today) return { kind: "past", message: "That’s in the past." };
  const held = ctx.blocked.find((r) => r.start <= iso && iso <= r.end);
  if (held) return heldMessage(held, ctx);

  const start = ctx.pendingStart;
  if (start && iso > start) {
    const lastDay = addDaysIso(start, MAX_LOAN_DAYS - 1);
    const between = ctx.blocked.find((r) => r.start > start && r.start <= iso);
    if (between) {
      return {
        kind: "crosses",
        message: `Your loan can’t run through ${formatRange(between.start, between.end)}, which is taken. Pick a return day before ${formatDay(between.start)}.`,
      };
    }
    if (iso > lastDay) {
      return {
        kind: "too_long",
        message: `Loans can be up to ${MAX_LOAN_DAYS} days. Pick a return day on or before ${formatDay(lastDay)}.`,
      };
    }
    return null;
  }

  const furthest = addDaysIso(ctx.today, MAX_DAYS_AHEAD);
  if (iso > furthest) {
    return { kind: "too_far", message: `Loans can start up to ${MAX_DAYS_AHEAD} days ahead, so by ${formatDay(furthest)}.` };
  }
  return null;
}

export type RangeDecision = { range: IsoRange | undefined; notice: string | null };

/** What picking `clicked` does to the selection, mirroring the rules loans.request enforces. */
export function decideRange(prev: IsoRange | undefined, clicked: string, ctx: Omit<BlockContext, "pendingStart">): RangeDecision {
  const pendingStart = prev && !prev.endDate ? prev.startDate : undefined;
  const block = blockFor(clicked, { ...ctx, pendingStart });

  if (block && (block.kind === "too_long" || block.kind === "crosses")) {
    // The day can't end this range, but it may be a fine start for a new one.
    if (!blockFor(clicked, ctx)) {
      return { range: { startDate: clicked }, notice: `${block.message} We started a new booking from ${formatDay(clicked)} instead.` };
    }
    return { range: prev, notice: block.message };
  }
  if (block) return { range: prev, notice: block.message };

  if (!pendingStart || clicked < pendingStart) return { range: { startDate: clicked }, notice: null };
  return { range: { startDate: pendingStart, endDate: clicked }, notice: null };
}
