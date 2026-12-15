import { internalMutation } from "./_generated/server";
import { upsertAutomationEvent } from "./lib/automation";
import { todayUtc } from "./lib/dates";

export const MISSED_RUN_AFTER_MS = 26 * 3_600_000;
const DAY_MS = 86_400_000;

// Elapsed time, not calendar dates, so this stays correct whatever timezone n8n schedules in.
export const missedRunCheck = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const state = await ctx.db
      .query("integrationState")
      .withIndex("by_key", (q) => q.eq("key", "singleton"))
      .unique();
    if (!state) {
      // Start the clock on first run so a fresh deployment doesn't alert immediately.
      await ctx.db.insert("integrationState", { key: "singleton", lastOverdueFetchAt: now });
      return { missed: false };
    }
    if (state.lastOverdueFetchAt !== undefined && now - state.lastOverdueFetchAt <= MISSED_RUN_AFTER_MS) {
      return { missed: false };
    }
    await upsertAutomationEvent(ctx, {
      idempotencyKey: `missed-run:${todayUtc(now)}`,
      kind: "missed_run",
      status: "failed",
      channel: "convex",
      workflow: "overdue-reminders",
      error: "The overdue reminder workflow has not fetched loans in over 26 hours.",
    });
    return { missed: true };
  },
});

export const retention = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const outboxCutoff = now - 30 * DAY_MS;
    const eventsCutoff = now - 180 * DAY_MS;
    let deleted = 0;
    const delivered = await ctx.db
      .query("webhookOutbox")
      .withIndex("by_status_next", (q) =>
        q.eq("status", "delivered").lt("nextAttemptAt", outboxCutoff),
      )
      .take(500);
    for (const row of delivered) {
      if ((row.deliveredAt ?? row.updatedAt) >= outboxCutoff) continue;
      await ctx.db.delete(row._id);
      deleted++;
    }
    const events = await ctx.db.query("automationEvents").order("asc").take(500);
    for (const row of events) {
      if (row._creationTime >= eventsCutoff) break;
      await ctx.db.delete(row._id);
      deleted++;
    }
    return { deleted };
  },
});
