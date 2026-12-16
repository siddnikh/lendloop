import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { upsertAutomationEvent } from "./lib/automation";
import type { OverdueLoansResponse } from "./lib/contracts";
import { daysBetween, isValidIsoDate, todayUtc } from "./lib/dates";
import { sanitizeOutbound } from "./lib/sanitize";
import { activityLoanId, appLink, flagUnconfirmed, notifyKey, unconfirmedKey } from "./outbox";
import { automationStatusValidator } from "./schema";

export const OVERDUE_BATCH_LIMIT = 100;
// One index query per scanned loan plus two gets per returned loan keeps this near 2,200 of
// Convex's 4,096 index ranges per transaction (and about 12,000 of 32,000 scanned documents).
const OVERDUE_SCAN_LIMIT = 2_000;
// A run that fetched just before midnight UTC may write back just after it.
const REMINDER_KEY_GRACE_MS = 3_600_000;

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
      .take(OVERDUE_SCAN_LIMIT);

    // With more overdue loans than one batch, the ones reminded longest ago go first, so the
    // same oldest loans do not take every day's batch.
    const candidates: { loan: Doc<"loans">; lastSent: string }[] = [];
    for (const loan of overdue) {
      const lastSent = await lastReminderSentDate(ctx, loan._id);
      if (lastSent === today) continue;
      candidates.push({ loan, lastSent: lastSent ?? "" });
    }
    candidates.sort(
      (a, b) =>
        a.lastSent.localeCompare(b.lastSent) || a.loan.endDate.localeCompare(b.loan.endDate),
    );

    const loans: OverdueLoansResponse["loans"] = [];
    for (const { loan } of candidates.slice(0, OVERDUE_BATCH_LIMIT)) {
      const reminderKey = `${loan._id}:${today}`;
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

async function lastReminderSentDate(ctx: QueryCtx, loanId: string): Promise<string | null> {
  const prefix = reminderIdempotencyKey(`${loanId}:`);
  // ISO dates sort as strings, so the newest reminder keys come first.
  const recent = await ctx.db
    .query("automationEvents")
    .withIndex("by_idempotencyKey", (q) =>
      q.gte("idempotencyKey", prefix).lt("idempotencyKey", `${prefix}\uffff`),
    )
    .order("desc")
    .take(5);
  const sent = recent.find((r) => r.status === "sent");
  return sent ? sent.idempotencyKey.slice(prefix.length) : null;
}

function acceptableReminderDates(now: number): Set<string> {
  return new Set([todayUtc(now), todayUtc(now - REMINDER_KEY_GRACE_MS)]);
}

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
    if (!acceptableReminderDates(Date.now()).has(keyDate)) return { ok: false as const };
    const loan = await ctx.db.get(loanId);
    if (!loan) return { ok: false as const };
    // Returned or cancelled between the fetch and the write-back: a real race, not an
    // error, so it is acknowledged but not recorded.
    if (loan.status !== "approved" || loan.endDate >= keyDate) {
      return { ok: true as const, result: "ignored" as const };
    }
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
    if (args.kind !== "notification") {
      const result = await upsertAutomationEvent(ctx, { ...args, loanId });
      return { ok: true as const, result };
    }
    const row = args.eventId ? await outboxRowFor(ctx, args.eventId, args.loanId) : null;
    if (!row) return { ok: false as const };
    const result = await upsertAutomationEvent(ctx, {
      ...args,
      loanId: loanId && activityLoanId(row),
    });
    if (args.status === "sent") {
      const flagged = await ctx.db
        .query("automationEvents")
        .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", unconfirmedKey(row.eventId)))
        .unique();
      // Deleted rather than marked sent: activity shows a delivery_failure by kind, so a kept
      // row would tell both parties a delivered notification had failed.
      if (flagged) await ctx.db.delete(flagged._id);
    } else {
      // A second execution of the same event can fail after the first one was confirmed;
      // that must not tell the parties a delivered notification failed.
      const notify = await ctx.db
        .query("automationEvents")
        .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", notifyKey(row.eventId)))
        .unique();
      // n8n's error workflow already alerts ops for a failed Discord post.
      if (notify?.status !== "sent") {
        await flagUnconfirmed(ctx, row, { reason: "could not be posted to Discord.", alert: false });
      }
    }
    return { ok: true as const, result };
  },
});

async function outboxRowFor(ctx: QueryCtx, eventId: string, loanId: string | undefined) {
  const row = await ctx.db
    .query("webhookOutbox")
    .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
    .unique();
  return row && row.loanId === loanId ? row : null;
}

// Asked by n8n after it has accepted an event and before it posts to Discord. Convex owns
// the answer, so a replayed or re-sent event is posted at most once per confirmed send.
export const notificationCheck = internalQuery({
  args: { eventId: v.string(), loanId: v.string() },
  handler: async (ctx, { eventId, loanId }) => {
    const row = await outboxRowFor(ctx, eventId, loanId);
    if (!row) return { ok: false as const };
    const sent = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", notifyKey(eventId)))
      .unique();
    return { ok: true as const, send: sent?.status !== "sent" };
  },
});
