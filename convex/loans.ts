import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { writeAudit } from "./lib/audit";
import { requireLoanParty } from "./lib/auth";
import {
  MAX_DAYS_AHEAD,
  MAX_LOAN_DAYS,
  addDays,
  daysBetween,
  parseIsoDate,
  rangesOverlap,
  todayUtc,
} from "./lib/dates";
import { appError } from "./lib/errors";
import { userMutation, userQuery } from "./lib/functions";
import { cleanText, requireLength } from "./lib/sanitize";
import { toLoanView, type LoanStatus, type LoanView } from "./lib/views";
import { enqueue } from "./outbox";
import { loanStatusValidator } from "./schema";

export const MAX_OPEN_REQUESTS = 10;
const LIST_LIMIT = 100;

function conflictForStatus(status: LoanStatus) {
  return appError("CONFLICT", `This request is already ${status}.`);
}

async function assertNoApprovedOverlap(
  ctx: MutationCtx,
  toolId: Id<"tools">,
  range: { startDate: string; endDate: string },
  ignoreLoanId?: Id<"loans">,
) {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
  if (approved.some((a) => a._id !== ignoreLoanId && rangesOverlap(a, range))) {
    throw appError("CONFLICT", "Those dates are already booked.");
  }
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
      throw appError("NOT_FOUND", "That tool isn't available any more.");
    }
    if (tool.ownerId === ctx.user._id) {
      throw appError("FORBIDDEN", "You can't borrow your own tool.");
    }
    const startDate = parseIsoDate(args.startDate, "Start date");
    const endDate = parseIsoDate(args.endDate, "End date");
    const today = todayUtc();
    if (startDate < today) throw appError("INVALID_INPUT", "The start date can't be in the past.");
    if (endDate < startDate) {
      throw appError("INVALID_INPUT", "The end date must be on or after the start date.");
    }
    if (daysBetween(startDate, endDate) + 1 > MAX_LOAN_DAYS) {
      throw appError("INVALID_INPUT", `A loan can last at most ${MAX_LOAN_DAYS} days.`);
    }
    if (startDate > addDays(today, MAX_DAYS_AHEAD)) {
      throw appError(
        "INVALID_INPUT",
        `You can request up to ${MAX_DAYS_AHEAD} days ahead.`,
      );
    }
    const note =
      args.note === undefined ? undefined : requireLength(cleanText(args.note), "Note", 0, 280);

    await assertNoApprovedOverlap(ctx, tool._id, { startDate, endDate });

    const open = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) =>
        q.eq("borrowerId", ctx.user._id).eq("status", "requested"),
      )
      .take(MAX_OPEN_REQUESTS + 1);
    if (open.some((l) => l.toolId === tool._id)) {
      throw appError("CONFLICT", "You already have an open request for this tool.");
    }
    if (open.length >= MAX_OPEN_REQUESTS) {
      throw appError("LIMIT", `You can have at most ${MAX_OPEN_REQUESTS} open requests.`);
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
    return loanId;
  },
});

export const approve = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }): Promise<null> => {
    const { loan } = await requireLoanParty(ctx, ctx.user, loanId, ["owner"]);
    if (loan.status !== "requested") throw conflictForStatus(loan.status);
    if (loan.startDate < todayUtc()) {
      throw appError(
        "CONFLICT",
        "This request has expired. Ask the borrower to send new dates.",
      );
    }
    const tool = await ctx.db.get(loan.toolId);
    if (!tool || tool.listingStatus !== "active") {
      throw appError("CONFLICT", "This listing has been removed.");
    }
    // Re-checked inside the transaction: serializable mutations mean two racing approvals
    // for overlapping dates cannot both commit.
    await assertNoApprovedOverlap(ctx, loan.toolId, loan, loan._id);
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
    await enqueue(ctx, {
      type: "loan.declined",
      loan: { ...loan, status: "declined" },
      toolName: await toolNameFor(ctx, loan),
      recipientRole: "borrower",
    });
    return null;
  },
});

export const cancel = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }): Promise<null> => {
    const { loan } = await requireLoanParty(ctx, ctx.user, loanId, ["borrower"]);
    const cancellable =
      loan.status === "requested" ||
      (loan.status === "approved" && loan.startDate > todayUtc());
    if (!cancellable) {
      if (loan.status === "approved") {
        throw appError("CONFLICT", "This loan has already started. Return the tool instead.");
      }
      throw conflictForStatus(loan.status);
    }
    await ctx.db.patch(loanId, {
      status: "cancelled",
      cancelledAt: Date.now(),
      cancelledBy: ctx.user._id,
      cancelReason: "borrower",
    });
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "loan.cancel",
      targetTable: "loans",
      targetId: loanId,
      details: { from: loan.status },
    });
    await enqueue(ctx, {
      type: "loan.cancelled",
      loan: { ...loan, status: "cancelled" },
      toolName: await toolNameFor(ctx, loan),
      recipientRole: "owner",
    });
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
        "This loan hasn't started yet. The borrower can cancel it instead.",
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
    await enqueue(ctx, {
      type: "loan.returned",
      loan: { ...loan, status: "returned" },
      toolName: await toolNameFor(ctx, loan),
      recipientRole: "borrower",
    });
    return null;
  },
});

export const listMyRequests = userQuery({
  args: { status: v.optional(loanStatusValidator) },
  handler: async (ctx, { status }): Promise<LoanView[]> => {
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
        .map((l) => toLoanView(ctx, l, ctx.user._id)),
    );
  },
});

export const listIncoming = userQuery({
  args: { status: v.optional(loanStatusValidator) },
  handler: async (ctx, { status }): Promise<LoanView[]> => {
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
        .map((l) => toLoanView(ctx, l, ctx.user._id)),
    );
  },
});

export const get = userQuery({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }): Promise<LoanView & { note?: string }> => {
    const loan = await ctx.db.get(loanId);
    const isParty =
      !!loan && (loan.ownerId === ctx.user._id || loan.borrowerId === ctx.user._id);
    if (!loan || (!isParty && ctx.user.role !== "admin")) {
      throw appError("NOT_FOUND", "That request doesn't exist.");
    }
    const view = await toLoanView(ctx, loan, ctx.user._id, { asAdmin: !isParty });
    return isParty && loan.note ? { ...view, note: loan.note } : view;
  },
});
