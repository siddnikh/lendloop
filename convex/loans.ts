import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { writeAudit } from "./lib/audit";
import { requireLoanParty } from "./lib/auth";
import {
  MAX_DAYS_AHEAD,
  MAX_LOAN_DAYS,
  addDays,
  blocksApproval,
  daysBetween,
  heldRange,
  isExpiredRequest,
  parseIsoDate,
  rangesOverlap,
  todayUtc,
} from "./lib/dates";
import { appError } from "./lib/errors";
import { userMutation, userQuery } from "./lib/functions";
import { cleanText, requireLength } from "./lib/sanitize";
import { currentDay, toLoanView, type LoanStatus, type LoanView } from "./lib/views";
import { notifyLoanEvent } from "./notifications";
import { enqueue } from "./outbox";
import { scheduleWatchNotifications } from "./watches";
import { loanStatusValidator } from "./schema";

export const MAX_OPEN_REQUESTS = 10;
const LIST_LIMIT = 100;
const EXPIRE_BATCH = 200;

function conflictForStatus(status: LoanStatus) {
  return appError("CONFLICT", `This request was already ${status}.`);
}

async function assertNoApprovedOverlap(
  ctx: MutationCtx,
  toolId: Id<"tools">,
  range: { startDate: string; endDate: string },
  today: string,
  approving?: { loanId: Id<"loans"> },
) {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
  const clash = approved.find((a) =>
    approving
      ? a._id !== approving.loanId && blocksApproval(a, range, today)
      : rangesOverlap(heldRange(a, today), range),
  );
  if (!clash) return;
  if (clash.endDate >= today) throw appError("CONFLICT", "Those dates are already booked. Pick different ones.");
  throw appError(
    "CONFLICT",
    approving
      ? "This tool hasn’t come back from its last loan. Mark that loan returned before approving another."
      : "This tool is still out with a neighbour. Pick dates from tomorrow onwards, and the lender can approve once it’s back.",
  );
}

async function toolNameFor(ctx: MutationCtx, loan: Doc<"loans">) {
  return (await ctx.db.get(loan.toolId))?.name ?? "a tool";
}

export const request = userMutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<Id<"loans">> => {
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.listingStatus !== "active") {
      throw appError("NOT_FOUND", "That tool isn’t listed any more.");
    }
    if (tool.ownerId === ctx.user._id) {
      throw appError("FORBIDDEN", "You can’t borrow your own tool.");
    }
    const startDate = parseIsoDate(args.startDate, "Start date");
    const endDate = parseIsoDate(args.endDate, "End date");
    const today = todayUtc();
    if (startDate < today) throw appError("INVALID_INPUT", "The first day can’t be in the past.");
    if (endDate < startDate) {
      throw appError("INVALID_INPUT", "The return day needs to be on or after the first day.");
    }
    if (daysBetween(startDate, endDate) + 1 > MAX_LOAN_DAYS) {
      throw appError("INVALID_INPUT", `Loans can be up to ${MAX_LOAN_DAYS} days. Pick a shorter stretch.`);
    }
    if (startDate > addDays(today, MAX_DAYS_AHEAD)) {
      throw appError(
        "INVALID_INPUT",
        `You can ask for dates up to ${MAX_DAYS_AHEAD} days ahead.`,
      );
    }
    const note =
      args.note === undefined ? undefined : requireLength(cleanText(args.note), "Note", 0, 280);

    await assertNoApprovedOverlap(ctx, tool._id, { startDate, endDate }, today);

    // Collected, not taken: expired rows must not crowd live ones out of the window. The
    // daily rollover keeps this small.
    const open = (
      await ctx.db
        .query("loans")
        .withIndex("by_borrower", (q) =>
          q.eq("borrowerId", ctx.user._id).eq("status", "requested"),
        )
        .collect()
    ).filter((l) => !isExpiredRequest(l, today));
    if (open.some((l) => l.toolId === tool._id)) {
      throw appError("CONFLICT", "You’ve already asked for this tool. You’ll find it in Borrowing.");
    }
    if (open.length >= MAX_OPEN_REQUESTS) {
      throw appError("LIMIT", `You have ${MAX_OPEN_REQUESTS} requests waiting already. Cancel one, or wait for a reply, then ask again.`);
    }

    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: ctx.user._id,
      startDate,
      endDate,
      note: note || undefined,
      status: "requested",
      requestedAt: Date.now(),
    });
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "loan.request",
      targetTable: "loans",
      targetId: loanId,
    });
    const loan = (await ctx.db.get(loanId))!;
    await enqueue(ctx, {
      type: "loan.requested",
      loan,
      toolName: tool.name,
      recipientRole: "owner",
    });
    await notifyLoanEvent(ctx, loan, { kind: "loan_requested" }, tool.name);
    return loanId;
  },
});

export const approve = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }): Promise<null> => {
    const { loan } = await requireLoanParty(ctx, ctx.user, loanId, ["owner"]);
    if (loan.status !== "requested") throw conflictForStatus(loan.status);
    const today = todayUtc();
    if (isExpiredRequest(loan, today)) {
      throw appError(
        "CONFLICT",
        "This request closed because its start date has passed.",
      );
    }
    const tool = await ctx.db.get(loan.toolId);
    if (!tool || tool.listingStatus !== "active") {
      throw appError("CONFLICT", "This tool has been removed.");
    }
    // Re-checked inside the transaction: serializable mutations mean two racing approvals
    // for overlapping dates cannot both commit.
    await assertNoApprovedOverlap(ctx, loan.toolId, loan, today, { loanId: loan._id });
    const now = Date.now();
    await ctx.db.patch(loanId, { status: "approved", decidedAt: now, decidedBy: ctx.user._id });
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "loan.approve",
      targetTable: "loans",
      targetId: loanId,
    });
    await enqueue(ctx, {
      type: "loan.approved",
      loan: { ...loan, status: "approved" },
      toolName: tool.name,
      recipientRole: "borrower",
    });
    await notifyLoanEvent(ctx, loan, { kind: "loan_approved" }, tool.name);
    return null;
  },
});

export const decline = userMutation({
  args: { loanId: v.id("loans"), reason: v.optional(v.string()) },
  handler: async (ctx, { loanId, reason }): Promise<null> => {
    const { loan } = await requireLoanParty(ctx, ctx.user, loanId, ["owner"]);
    if (loan.status !== "requested") throw conflictForStatus(loan.status);
    const declineReason =
      reason === undefined ? undefined : requireLength(cleanText(reason), "Reason", 0, 200);
    await ctx.db.patch(loanId, {
      status: "declined",
      decidedAt: Date.now(),
      decidedBy: ctx.user._id,
      declineReason: declineReason || undefined,
    });
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "loan.decline",
      targetTable: "loans",
      targetId: loanId,
    });
    const toolName = await toolNameFor(ctx, loan);
    await enqueue(ctx, {
      type: "loan.declined",
      loan: { ...loan, status: "declined" },
      toolName,
      recipientRole: "borrower",
    });
    await notifyLoanEvent(ctx, loan, { kind: "loan_declined", reason: declineReason || undefined }, toolName);
    return null;
  },
});

export const cancel = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }): Promise<null> => {
    const { loan, as } = await requireLoanParty(ctx, ctx.user, loanId, ["borrower", "owner"]);
    if (as === "owner" && loan.status === "requested") {
      throw appError("FORBIDDEN", "Decline the request instead.");
    }
    const cancellable =
      loan.status === "requested" ||
      (loan.status === "approved" && loan.startDate > todayUtc());
    if (!cancellable) {
      if (loan.status === "approved") {
        throw appError(
          "CONFLICT",
          as === "owner"
            ? "This loan has already started. Mark it returned when it’s back."
            : "This loan has already started. Bring it back and the lender will mark it returned.",
        );
      }
      throw conflictForStatus(loan.status);
    }
    await ctx.db.patch(loanId, {
      status: "cancelled",
      cancelledAt: Date.now(),
      cancelledBy: ctx.user._id,
      cancelReason: as,
    });
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "loan.cancel",
      targetTable: "loans",
      targetId: loanId,
      details: { from: loan.status, by: as },
    });
    const toolName = await toolNameFor(ctx, loan);
    await enqueue(ctx, {
      type: "loan.cancelled",
      loan: { ...loan, status: "cancelled" },
      toolName,
      recipientRole: as === "owner" ? "borrower" : "owner",
    });
    await notifyLoanEvent(
      ctx,
      loan,
      { kind: "loan_cancelled", by: as, wasApproved: loan.status === "approved" },
      toolName,
    );
    if (loan.status === "approved") await scheduleWatchNotifications(ctx, loan);
    return null;
  },
});

export const markReturned = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }): Promise<null> => {
    const { loan } = await requireLoanParty(ctx, ctx.user, loanId, ["owner"]);
    if (loan.status !== "approved") throw conflictForStatus(loan.status);
    if (loan.startDate > todayUtc()) {
      throw appError(
        "CONFLICT",
        "This loan hasn’t started yet. Cancel the booking instead.",
      );
    }
    await ctx.db.patch(loanId, {
      status: "returned",
      returnedAt: Date.now(),
      returnedBy: ctx.user._id,
    });
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "loan.return",
      targetTable: "loans",
      targetId: loanId,
    });
    const toolName = await toolNameFor(ctx, loan);
    await enqueue(ctx, {
      type: "loan.returned",
      loan: { ...loan, status: "returned" },
      toolName,
      recipientRole: "borrower",
    });
    await notifyLoanEvent(ctx, loan, { kind: "loan_returned" }, toolName);
    await scheduleWatchNotifications(ctx, loan);
    return null;
  },
});

export const listMyRequests = userQuery({
  args: { status: v.optional(loanStatusValidator) },
  handler: async (ctx, { status }): Promise<LoanView[]> => {
    const today = await currentDay(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) =>
        status
          ? q.eq("borrowerId", ctx.user._id).eq("status", status)
          : q.eq("borrowerId", ctx.user._id),
      )
      .collect();
    return Promise.all(
      loans
        .sort((a, b) => b.requestedAt - a.requestedAt)
        .slice(0, LIST_LIMIT)
        .map((l) => toLoanView(ctx, l, ctx.user._id, { today })),
    );
  },
});

export const listIncoming = userQuery({
  args: { status: v.optional(loanStatusValidator) },
  handler: async (ctx, { status }): Promise<LoanView[]> => {
    const today = await currentDay(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) =>
        status ? q.eq("ownerId", ctx.user._id).eq("status", status) : q.eq("ownerId", ctx.user._id),
      )
      .collect();
    return Promise.all(
      loans
        .sort((a, b) => b.requestedAt - a.requestedAt)
        .slice(0, LIST_LIMIT)
        .map((l) => toLoanView(ctx, l, ctx.user._id, { today })),
    );
  },
});

export const get = userQuery({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }): Promise<LoanView> => {
    const loan = await ctx.db.get(loanId);
    const isParty =
      !!loan && (loan.ownerId === ctx.user._id || loan.borrowerId === ctx.user._id);
    if (!loan || (!isParty && ctx.user.role !== "admin")) {
      throw appError("NOT_FOUND", "We couldn’t find that request.");
    }
    return toLoanView(ctx, loan, ctx.user._id, {
      today: await currentDay(ctx),
      asAdmin: !isParty,
    });
  },
});

async function expireStaleRequests(ctx: MutationCtx, today: string): Promise<number> {
  // A request's end date is at most MAX_LOAN_DAYS - 1 after its start, so every expired
  // request (start before today) ends before today + MAX_LOAN_DAYS - 1.
  const candidates = await ctx.db
    .query("loans")
    .withIndex("by_status_endDate", (q) =>
      q.eq("status", "requested").lt("endDate", addDays(today, MAX_LOAN_DAYS - 1)),
    )
    .collect();
  const stale = candidates.filter((l) => isExpiredRequest(l, today));
  const now = Date.now();
  for (const loan of stale.slice(0, EXPIRE_BATCH)) {
    await ctx.db.patch(loan._id, {
      status: "cancelled",
      cancelledAt: now,
      cancelReason: "expired",
    });
    await writeAudit(ctx, {
      actorId: null,
      action: "loan.expire",
      targetTable: "loans",
      targetId: loan._id,
    });
  }
  if (stale.length > EXPIRE_BATCH) {
    await ctx.scheduler.runAfter(0, internal.loans.expireRequests, {});
  }
  return Math.min(stale.length, EXPIRE_BATCH);
}

export const expireRequests = internalMutation({
  args: {},
  handler: async (ctx) => ({ expired: await expireStaleRequests(ctx, todayUtc()) }),
});

// Runs just after UTC midnight: touching the clock document re-runs every date-dependent
// query (see currentDay), and requests whose start date has passed are closed.
export const dailyRollover = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const day = todayUtc(now);
    const clock = await ctx.db
      .query("clock")
      .withIndex("by_key", (q) => q.eq("key", "day"))
      .unique();
    if (clock) await ctx.db.patch(clock._id, { day, tickedAt: now });
    else await ctx.db.insert("clock", { key: "day", day, tickedAt: now });
    return { day, expired: await expireStaleRequests(ctx, day) };
  },
});
