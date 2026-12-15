import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { upsertAutomationEvent } from "./lib/automation";
import type { OverdueLoansResponse } from "./lib/contracts";
import { daysBetween, isValidIsoDate, todayUtc } from "./lib/dates";
import { sanitizeOutbound } from "./lib/sanitize";
import { appLink } from "./outbox";
import { automationStatusValidator } from "./schema";

export const OVERDUE_BATCH_LIMIT = 100;

export function reminderIdempotencyKey(reminderKey: string) {
  return `reminder:${reminderKey}`;
}

// A mutation rather than a query only because it records the fetch heartbeat
// that the missed-run check relies on.
export const overdueLoans = internalMutation({
  args: {},
  handler: async (ctx): Promise<OverdueLoansResponse> => {
    const now = Date.now();
    const today = todayUtc(now);
    const state = await ctx.db
      .query("integrationState")
      .withIndex("by_key", (q) => q.eq("key", "singleton"))
      .unique();
    if (state) await ctx.db.patch(state._id, { lastOverdueFetchAt: now });
    else await ctx.db.insert("integrationState", { key: "singleton", lastOverdueFetchAt: now });

    const overdue = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) => q.eq("status", "approved").lt("endDate", today))
      .take(500);

    const loans: OverdueLoansResponse["loans"] = [];
    for (const loan of overdue) {
      if (loans.length >= OVERDUE_BATCH_LIMIT) break;
      const reminderKey = `${loan._id}:${today}`;
      const existing = await ctx.db
        .query("automationEvents")
        .withIndex("by_idempotencyKey", (q) =>
          q.eq("idempotencyKey", reminderIdempotencyKey(reminderKey)),
        )
        .unique();
      if (existing?.status === "sent") continue;
      const borrower = await ctx.db.get(loan.borrowerId);
      const tool = await ctx.db.get(loan.toolId);
      loans.push({
        loanId: loan._id,
        reminderKey,
        borrowerFirstName: sanitizeOutbound(borrower?.firstName ?? "Neighbour", 40),
        toolName: sanitizeOutbound(tool?.name ?? "a tool", 60),
        endDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, today),
        link: appLink(loan._id),
      });
    }
    return { v: 1, reminderDate: today, loans };
  },
});

export const recordReminder = internalMutation({
  args: {
    reminderKey: v.string(),
    loanId: v.string(),
    status: automationStatusValidator,
    n8nExecutionId: v.string(),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const loanId = ctx.db.normalizeId("loans", args.loanId);
    const [keyLoanId, keyDate] = args.reminderKey.split(":");
    if (!loanId || keyLoanId !== args.loanId || !isValidIsoDate(keyDate ?? "")) {
      return { ok: false as const };
    }
    if (!(await ctx.db.get(loanId))) return { ok: false as const };
    const result = await upsertAutomationEvent(ctx, {
      idempotencyKey: reminderIdempotencyKey(args.reminderKey),
      kind: "reminder",
      status: args.status,
      channel: "discord",
      loanId,
      n8nExecutionId: args.n8nExecutionId,
      workflow: "overdue-reminders",
      error: args.error,
    });
    return { ok: true as const, result };
  },
});

export const recordAutomationEvent = internalMutation({
  args: {
    idempotencyKey: v.string(),
    kind: v.union(v.literal("notification"), v.literal("workflow_error")),
    status: automationStatusValidator,
    channel: v.union(v.literal("discord"), v.literal("n8n")),
    eventId: v.optional(v.string()),
    loanId: v.optional(v.string()),
    workflow: v.optional(v.string()),
    n8nExecutionId: v.string(),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let loanId = undefined;
    if (args.loanId !== undefined) {
      const normalized = ctx.db.normalizeId("loans", args.loanId);
      if (!normalized || !(await ctx.db.get(normalized))) return { ok: false as const };
      loanId = normalized;
    }
    const result = await upsertAutomationEvent(ctx, { ...args, loanId });
    return { ok: true as const, result };
  },
});
