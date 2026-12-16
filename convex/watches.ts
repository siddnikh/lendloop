import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { todayUtc } from "./lib/dates";
import { appError } from "./lib/errors";
import { userMutation } from "./lib/functions";
import { approvedLoans, availabilityDetailFrom } from "./lib/views";
import { enqueueToolAvailable } from "./outbox";

export const MAX_ACTIVE_WATCHES = 100;
const NOTIFY_BATCH = 50;

export const watch = userMutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }): Promise<null> => {
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.listingStatus !== "active") {
      throw appError("NOT_FOUND", "That tool isn’t listed any more.");
    }
    if (tool.ownerId === ctx.user._id) {
      throw appError("FORBIDDEN", "You can’t set an alert on your own tool.");
    }
    const existing = await ctx.db
      .query("toolWatches")
      .withIndex("by_user_tool", (q) => q.eq("userId", ctx.user._id).eq("toolId", toolId))
      .unique();
    if (existing && existing.notifiedAt === undefined) return null;
    const active = await ctx.db
      .query("toolWatches")
      .withIndex("by_user_notified", (q) => q.eq("userId", ctx.user._id).eq("notifiedAt", undefined))
      .take(MAX_ACTIVE_WATCHES);
    if (active.length >= MAX_ACTIVE_WATCHES) {
      throw appError("LIMIT", `You can have alerts on up to ${MAX_ACTIVE_WATCHES} tools. Turn one off to add another.`);
    }
    // A watch that already fired is re-armed rather than duplicated.
    if (existing) await ctx.db.patch(existing._id, { notifiedAt: undefined, createdAt: Date.now() });
    else await ctx.db.insert("toolWatches", { toolId, userId: ctx.user._id, createdAt: Date.now() });
    return null;
  },
});

export const unwatch = userMutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }): Promise<null> => {
    const existing = await ctx.db
      .query("toolWatches")
      .withIndex("by_user_tool", (q) => q.eq("userId", ctx.user._id).eq("toolId", toolId))
      .unique();
    if (existing) await ctx.db.delete(existing._id);
    return null;
  },
});

// Called from the mutation that returned or cancelled a loan. The fan-out runs as its own
// mutation so a tool with many watchers can't push the loan transition past its limits.
export async function scheduleWatchNotifications(ctx: MutationCtx, loan: Doc<"loans">) {
  await ctx.scheduler.runAfter(0, internal.watches.notifyAvailable, {
    toolId: loan.toolId,
    freedByLoanId: loan._id,
  });
}

async function notifyWatcher(
  ctx: MutationCtx,
  watch: Doc<"toolWatches">,
  tool: Doc<"tools">,
  freedByLoanId: Id<"loans">,
  day: string,
) {
  const now = Date.now();
  await ctx.db.patch(watch._id, { notifiedAt: now });
  const user = await ctx.db.get(watch.userId);
  if (!user) return;
  await ctx.db.insert("notifications", {
    userId: user._id,
    kind: "tool_available",
    toolId: tool._id,
    title: `${tool.name} is free again`,
    body: "You asked to hear when it’s back. It’s open for requests now.",
    link: `/tools/${tool._id}`,
    createdAt: now,
  });
  await enqueueToolAvailable(ctx, { tool, recipient: user, freedByLoanId, day });
}

// Idempotent: each watch is marked notified in the same transaction that notifies it, so a
// re-run or a second trigger only reaches watchers who have not been told yet.
export const notifyAvailable = internalMutation({
  args: { toolId: v.id("tools"), freedByLoanId: v.id("loans") },
  handler: async (ctx, { toolId, freedByLoanId }) => {
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.listingStatus !== "active") return { notified: 0 };
    const today = todayUtc();
    // Cancelling a future booking while the tool is out with someone else frees nothing.
    if (availabilityDetailFrom(await approvedLoans(ctx, toolId), today).status === "on_loan") {
      return { notified: 0 };
    }
    const pending = await ctx.db
      .query("toolWatches")
      .withIndex("by_tool_notified", (q) => q.eq("toolId", toolId).eq("notifiedAt", undefined))
      .take(NOTIFY_BATCH);
    for (const w of pending) await notifyWatcher(ctx, w, tool, freedByLoanId, today);
    if (pending.length === NOTIFY_BATCH) {
      await ctx.scheduler.runAfter(0, internal.watches.notifyAvailable, { toolId, freedByLoanId });
    }
    return { notified: pending.length };
  },
});
