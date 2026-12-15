import { v } from "convex/values";
import { internal } from "./_generated/api";
import { env, internalAction, internalMutation, type MutationCtx } from "./_generated/server";
import { upsertAutomationEvent, type AutomationEventInput } from "./lib/automation";
import { todayUtc } from "./lib/dates";
import { redact } from "./lib/sanitize";

export const MISSED_RUN_AFTER_MS = 26 * 3_600_000;
const DAY_MS = 86_400_000;
const OPS_ALERT_TIMEOUT_MS = 10_000;
// Discord message flag that stops link previews.
const SUPPRESS_EMBEDS = 1 << 2;

// These failures happen exactly when n8n may be down, so the alert goes from Convex straight
// to Discord instead of through n8n. Only a newly recorded failure alerts, so a sweep that
// sees the same problem again stays quiet.
export async function recordOpsFailure(
  ctx: MutationCtx,
  input: AutomationEventInput & { status: "failed" },
  alert: string,
) {
  const result = await upsertAutomationEvent(ctx, input);
  if (result === "recorded") {
    await ctx.scheduler.runAfter(0, internal.maintenance.alertOps, { text: alert });
  }
  return result;
}

export const alertOps = internalAction({
  args: { text: v.string() },
  handler: async (_ctx, { text }) => {
    const url = env.OPS_DISCORD_WEBHOOK_URL;
    if (!url) return { sent: false };
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: `[LendLoop] ${redact(text, 1800)}`,
          allowed_mentions: { parse: [] },
          flags: SUPPRESS_EMBEDS,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(OPS_ALERT_TIMEOUT_MS),
      });
      if (!response.ok) console.warn("ops.alert", { httpStatus: response.status });
      return { sent: response.ok };
    } catch (err) {
      console.warn("ops.alert", { error: err instanceof Error ? err.name : "unknown" });
      return { sent: false };
    }
  },
});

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
    await recordOpsFailure(
      ctx,
      {
        idempotencyKey: `missed-run:${todayUtc(now)}`,
        kind: "missed_run",
        status: "failed",
        channel: "convex",
        workflow: "overdue-reminders",
        error: "The overdue reminder workflow has not fetched loans in over 26 hours.",
      },
      "Missed run: the overdue reminder workflow has not fetched loans in over 26 hours. Check that n8n is up and the workflow is published.",
    );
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
