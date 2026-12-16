import { paginationOptsValidator, type PaginationResult } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { writeAudit } from "./lib/audit";
import { daysBetween, todayUtc } from "./lib/dates";
import { appError } from "./lib/errors";
import { adminMutation, adminQuery } from "./lib/functions";
import { memberSince, profilePhotoUrl } from "./lib/profile";
import { cleanSingleLine, requireLength } from "./lib/sanitize";
import { currentDay, toLoanView, toolPhotoUrl, toPublicPerson, type AdminLoanView } from "./lib/views";
import { deadKey, unconfirmedKey } from "./outbox";
import { loanStatusValidator } from "./schema";
import { cancelOpenLoansForRemovedTool } from "./tools";

const OUTBOX_STATUSES = ["pending", "delivering", "delivered", "dead"] as const;
const RETRY_ALL_LIMIT = 100;
const UNCONFIRMED_PREFIX = unconfirmedKey("");

export const removeTool = adminMutation({
  args: { toolId: v.id("tools"), note: v.optional(v.string()) },
  handler: async (ctx, { toolId, note }): Promise<null> => {
    const tool = await ctx.db.get(toolId);
    if (!tool) throw appError("NOT_FOUND", "That listing doesn’t exist.");
    if (tool.listingStatus === "removed") return null;
    const removalNote =
      note === undefined ? undefined : requireLength(cleanSingleLine(note), "Note", 0, 200);
    const now = Date.now();
    await ctx.db.patch(toolId, {
      listingStatus: "removed",
      removedAt: now,
      removedBy: ctx.user._id,
      removalReason: "admin_removed",
      removalNote: removalNote || undefined,
      updatedAt: now,
    });
    await cancelOpenLoansForRemovedTool(ctx, tool, ctx.user._id, { includeFutureBookings: true });
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "tool.admin_remove",
      targetTable: "tools",
      targetId: toolId,
      details: { ownerId: tool.ownerId },
    });
    return null;
  },
});

export const listAllLoans = adminQuery({
  args: { status: v.optional(loanStatusValidator), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { status, paginationOpts }): Promise<PaginationResult<AdminLoanView>> => {
    const today = await currentDay(ctx);
    const page = status
      ? await ctx.db
          .query("loans")
          .withIndex("by_status_endDate", (q) => q.eq("status", status))
          .order("desc")
          .paginate(paginationOpts)
      : await ctx.db.query("loans").order("desc").paginate(paginationOpts);
    const views = await Promise.all(
      page.page.map(async (loan): Promise<AdminLoanView> => {
        const view = await toLoanView(ctx, loan, ctx.user._id, { today, asAdmin: true });
        return {
          ...view,
          owner: toPublicPerson(await ctx.db.get(loan.ownerId)),
          borrower: toPublicPerson(await ctx.db.get(loan.borrowerId)),
        };
      }),
    );
    return { ...page, page: views };
  },
});

export const listLenders = adminQuery({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status_category", (q) => q.eq("listingStatus", "active"))
      .collect();
    const counts = new Map<Id<"users">, number>();
    for (const t of tools) counts.set(t.ownerId, (counts.get(t.ownerId) ?? 0) + 1);
    const lenders = await Promise.all(
      [...counts.entries()].map(async ([ownerId, activeListings]) => {
        const user = await ctx.db.get(ownerId);
        if (!user) return null;
        const completed = await ctx.db
          .query("loans")
          .withIndex("by_owner", (q) => q.eq("ownerId", ownerId).eq("status", "returned"))
          .collect();
        return {
          id: user._id,
          firstName: user.firstName,
          imageUrl: profilePhotoUrl(user.imageUrl),
          memberSince: memberSince(user),
          activeListings,
          completedLoans: completed.length,
          trustedLender: user.trustedLender,
        };
      }),
    );
    return lenders
      .filter((l): l is NonNullable<typeof l> => l !== null)
      .sort((a, b) => a.firstName.localeCompare(b.firstName));
  },
});

export const setTrustedLender = adminMutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }): Promise<null> => {
    const user = await ctx.db.get(userId);
    if (!user) throw appError("NOT_FOUND", "That user doesn’t exist.");
    await ctx.db.patch(userId, {
      trustedLender: trusted,
      trustedLenderSetBy: ctx.user._id,
      trustedLenderSetAt: Date.now(),
    });
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "user.set_trusted",
      targetTable: "users",
      targetId: userId,
      details: { trusted },
    });
    return null;
  },
});

function outboxSummary(row: Doc<"webhookOutbox">) {
  return {
    id: row._id,
    eventId: row.eventId,
    eventType: row.eventType,
    loanId: row.loanId,
    attempts: row.attempts,
    lastHttpStatus: row.lastHttpStatus ?? null,
    lastError: row.lastError ?? null,
    updatedAt: row.updatedAt,
  };
}

export const integrationHealth = adminQuery({
  args: {},
  handler: async (ctx) => {
    const outbox = {} as Record<(typeof OUTBOX_STATUSES)[number], number>;
    for (const status of OUTBOX_STATUSES) {
      // Bounded count: the health page only needs to know "many", not an exact huge number.
      const rows = await ctx.db
        .query("webhookOutbox")
        .withIndex("by_status_next", (q) => q.eq("status", status))
        .take(1000);
      outbox[status] = rows.length;
    }
    const dead = await ctx.db
      .query("webhookOutbox")
      .withIndex("by_status_next", (q) => q.eq("status", "dead"))
      .order("desc")
      .take(20);
    const failureKinds = ["delivery_failure", "workflow_error", "missed_run", "reminder", "notification"] as const;
    const failures: Doc<"automationEvents">[] = [];
    for (const kind of failureKinds) {
      failures.push(
        ...(await ctx.db
          .query("automationEvents")
          .withIndex("by_kind_status", (q) => q.eq("kind", kind).eq("status", "failed"))
          .order("desc")
          .take(20)),
      );
    }
    const flagged = await ctx.db
      .query("automationEvents")
      .withIndex("by_kind_status", (q) => q.eq("kind", "delivery_failure").eq("status", "failed"))
      .order("desc")
      .take(100);
    const unconfirmed: Doc<"webhookOutbox">[] = [];
    for (const event of flagged) {
      if (!event.idempotencyKey.startsWith(UNCONFIRMED_PREFIX) || !event.eventId) continue;
      const row = await ctx.db
        .query("webhookOutbox")
        .withIndex("by_eventId", (q) => q.eq("eventId", event.eventId!))
        .unique();
      if (row?.status === "delivered") unconfirmed.push(row);
      if (unconfirmed.length >= 20) break;
    }
    const state = await ctx.db
      .query("integrationState")
      .withIndex("by_key", (q) => q.eq("key", "singleton"))
      .unique();
    return {
      outbox: { ...outbox, unconfirmed: unconfirmed.length },
      dead: dead.map(outboxSummary),
      unconfirmed: unconfirmed.map(outboxSummary),
      failures: failures
        .sort((a, b) => b.occurredAt - a.occurredAt)
        .slice(0, 20)
        .map((f) => ({
          id: f._id,
          kind: f.kind,
          channel: f.channel,
          loanId: f.loanId ?? null,
          workflow: f.workflow ?? null,
          n8nExecutionId: f.n8nExecutionId ?? null,
          detail: f.detail ?? null,
          occurredAt: f.occurredAt,
        })),
      lastOverdueFetchAt: state?.lastOverdueFetchAt ?? null,
    };
  },
});

async function unconfirmedEvent(ctx: MutationCtx, eventId: string) {
  const event = await ctx.db
    .query("automationEvents")
    .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", unconfirmedKey(eventId)))
    .unique();
  return event?.status === "failed" ? event : null;
}

// The dead-letter record is cleared like the unconfirmed flag, so a successful retry stops
// showing as a failure and a retry that dies again records and alerts afresh.
async function requeue(ctx: MutationCtx, row: Doc<"webhookOutbox">, actorId: Id<"users">) {
  const deadEvent = await ctx.db
    .query("automationEvents")
    .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", deadKey(row.eventId)))
    .unique();
  if (deadEvent) await ctx.db.delete(deadEvent._id);
  const now = Date.now();
  await ctx.db.patch(row._id, { status: "pending", attempts: 0, nextAttemptAt: now, updatedAt: now });
  await ctx.scheduler.runAfter(0, internal.outbox.deliver, { outboxId: row._id });
  await writeAudit(ctx, {
    actorId,
    action: "outbox.retry",
    targetTable: "webhookOutbox",
    targetId: row._id,
    details: { previousStatus: row.status },
  });
}

// A delivered row may only be re-sent once it has been flagged unconfirmed; otherwise an
// admin could re-post any notification. The flag is cleared so that, if the re-send is not
// confirmed either, the sweeper flags and alerts again.
export const retryOutbox = adminMutation({
  args: { outboxId: v.id("webhookOutbox") },
  handler: async (ctx, { outboxId }): Promise<null> => {
    const row = await ctx.db.get(outboxId);
    if (!row) throw appError("NOT_FOUND", "That delivery doesn’t exist.");
    if (row.status === "delivered") {
      const flag = await unconfirmedEvent(ctx, row.eventId);
      if (!flag) throw appError("CONFLICT", "That notification was delivered and can’t be resent.");
      await ctx.db.delete(flag._id);
    } else if (row.status !== "dead") {
      throw appError("CONFLICT", "Only failed deliveries can be retried.");
    }
    await requeue(ctx, row, ctx.user._id);
    return null;
  },
});

// Unconfirmed rows are left out on purpose: n8n may have posted them and only the
// write-back was lost, so re-sending is a per-row decision.
export const retryAllDead = adminMutation({
  args: {},
  handler: async (ctx): Promise<{ retried: number; remaining: boolean }> => {
    const dead = await ctx.db
      .query("webhookOutbox")
      .withIndex("by_status_next", (q) => q.eq("status", "dead"))
      .take(RETRY_ALL_LIMIT + 1);
    const batch = dead.slice(0, RETRY_ALL_LIMIT);
    for (const row of batch) await requeue(ctx, row, ctx.user._id);
    return { retried: batch.length, remaining: dead.length > RETRY_ALL_LIMIT };
  },
});

export const auditFor = adminQuery({
  args: { targetTable: v.string(), targetId: v.string() },
  handler: async (ctx, { targetTable, targetId }) => {
    const rows = await ctx.db
      .query("auditLog")
      .withIndex("by_target", (q) => q.eq("targetTable", targetTable).eq("targetId", targetId))
      .order("desc")
      .take(100);
    return rows.map((r) => ({
      id: r._id,
      action: r.action,
      actorId: r.actorId,
      details: r.details ?? null,
      at: r.at,
    }));
  },
});

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const STALE_REQUEST_MS = 2 * DAY_MS;
const RECENT_REMOVAL_MS = 7 * DAY_MS;
const OVERVIEW_CAP = 100;
const OVERVIEW_PREVIEW = 3;

async function loanPreview(ctx: QueryCtx, loan: Doc<"loans">, today: string) {
  const [tool, owner, borrower] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(loan.ownerId),
    ctx.db.get(loan.borrowerId),
  ]);
  return {
    id: loan._id,
    toolName: tool?.name ?? "Removed tool",
    owner: toPublicPerson(owner),
    borrower: toPublicPerson(borrower),
    startDate: loan.startDate,
    endDate: loan.endDate,
    requestedAt: loan.requestedAt,
    daysOverdue: Math.max(0, daysBetween(loan.endDate, today)),
  };
}

// Counts are capped at OVERVIEW_CAP; `more` tells the UI to show "100+" rather than a false total.
// The rolling windows read Date.now(), which Convex fixes per run, so they move forward whenever
// these tables change or the clock document ticks at midnight, not continuously.
export const overview = adminQuery({
  args: {},
  handler: async (ctx) => {
    const today = await currentDay(ctx);
    const now = Date.now();

    const overdue = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) => q.eq("status", "approved").lt("endDate", today))
      .take(OVERVIEW_CAP + 1);
    const current = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) => q.eq("status", "approved").gte("endDate", today))
      .take(OVERVIEW_CAP + 1);
    const requested = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) => q.eq("status", "requested"))
      .take(OVERVIEW_CAP * 5);
    const staleCutoff = now - STALE_REQUEST_MS;
    const stale = requested
      .filter((l) => l.requestedAt <= staleCutoff)
      .sort((a, b) => a.requestedAt - b.requestedAt);

    const removalCutoff = now - RECENT_REMOVAL_MS;
    const removedTools = (
      await ctx.db
        .query("tools")
        .withIndex("by_status_category", (q) => q.eq("listingStatus", "removed"))
        .take(OVERVIEW_CAP * 5)
    )
      .filter((t) => (t.removedAt ?? 0) >= removalCutoff)
      .sort((a, b) => (b.removedAt ?? 0) - (a.removedAt ?? 0));
    const removed = await Promise.all(
      removedTools.slice(0, OVERVIEW_CAP).map(async (tool) => {
        const stillOut = await ctx.db
          .query("loans")
          .withIndex("by_tool", (q) => q.eq("toolId", tool._id).eq("status", "approved"))
          .take(1);
        const loan = stillOut[0];
        return {
          id: tool._id,
          name: tool.name,
          owner: toPublicPerson(await ctx.db.get(tool.ownerId)),
          removalReason: tool.removalReason ?? null,
          removalNote: tool.removalNote ?? null,
          removedAt: tool.removedAt ?? tool.updatedAt,
          // Only a loan that has started means the tool is physically with a borrower.
          loanStillOutId: loan && loan.startDate <= today ? loan._id : null,
        };
      }),
    );

    const dayCutoff = now - DAY_MS;
    // A row is delivered within minutes of its nextAttemptAt, so an hour's margin covers it.
    const delivered = await ctx.db
      .query("webhookOutbox")
      .withIndex("by_status_next", (q) => q.eq("status", "delivered").gt("nextAttemptAt", dayCutoff - HOUR_MS))
      .take(1000);
    const dead = await ctx.db
      .query("webhookOutbox")
      .withIndex("by_status_next", (q) => q.eq("status", "dead"))
      .take(1000);

    return {
      today,
      overdue: {
        count: Math.min(overdue.length, OVERVIEW_CAP),
        more: overdue.length > OVERVIEW_CAP,
        preview: await Promise.all(overdue.slice(0, OVERVIEW_PREVIEW).map((l) => loanPreview(ctx, l, today))),
      },
      onLoanNow: {
        count: Math.min(overdue.length + current.filter((l) => l.startDate <= today).length, OVERVIEW_CAP),
        more: overdue.length > OVERVIEW_CAP || current.length > OVERVIEW_CAP,
      },
      bookedAhead: Math.min(current.filter((l) => l.startDate > today).length, OVERVIEW_CAP),
      pendingRequests: { count: requested.length, more: requested.length >= OVERVIEW_CAP * 5 },
      staleAfterDays: STALE_REQUEST_MS / DAY_MS,
      staleRequests: {
        count: stale.length,
        preview: await Promise.all(stale.slice(0, OVERVIEW_PREVIEW).map((l) => loanPreview(ctx, l, today))),
      },
      removedListings: {
        count: removed.length,
        stillOut: removed.filter((r) => r.loanStillOutId !== null).length,
        preview: removed.slice(0, OVERVIEW_PREVIEW * 2),
      },
      deliveries24h: {
        sent: delivered.filter((r) => (r.deliveredAt ?? r.updatedAt) >= dayCutoff).length,
        failed: dead.filter((r) => r.updatedAt >= dayCutoff).length,
      },
    };
  },
});

const STATS_CAP = 2000;
const STATS_WEEKS = 8;
const WEEK_MS = 7 * DAY_MS;
const TOP_TOOLS = 5;

// Each table read is capped at STATS_CAP (newest loans first); `capped` tells the UI the numbers
// cover only that slice. Windows are rolling ("last 7 days"), not calendar weeks.
// Definitions:
// - approval rate: of requests the owner answered (decidedAt set), the share not declined.
//   Expired or withdrawn requests were never answered, so they are left out.
// - reply time: mean of decidedAt - requestedAt over the same answered requests.
// - on time: returned on or before the end date, comparing UTC days.
// - most borrowed: loans that were approved, including ones since returned.
export const stats = adminQuery({
  args: {},
  handler: async (ctx) => {
    await currentDay(ctx);
    const now = Date.now();
    const users = await ctx.db.query("users").order("desc").take(STATS_CAP + 1);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status_category", (q) => q.eq("listingStatus", "active"))
      .order("desc")
      .take(STATS_CAP + 1);
    const loans = await ctx.db.query("loans").order("desc").take(STATS_CAP + 1);
    const capped = [users, tools, loans].some((rows) => rows.length > STATS_CAP);
    const people = users.slice(0, STATS_CAP);
    const listings = tools.slice(0, STATS_CAP);
    const loanRows = loans.slice(0, STATS_CAP);

    const byCategory = new Map<Doc<"tools">["category"], number>();
    for (const t of listings) byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + 1);

    const weekly = Array.from({ length: STATS_WEEKS }, (_, i) => {
      const end = now - (STATS_WEEKS - 1 - i) * WEEK_MS;
      return { start: end - WEEK_MS, end, count: 0 };
    });
    for (const loan of loanRows) {
      const bucket = weekly.find((w) => loan.requestedAt > w.start && loan.requestedAt <= w.end);
      if (bucket) bucket.count++;
    }

    const answered = loanRows.filter((l) => l.decidedAt !== undefined);
    const approved = answered.filter((l) => l.status !== "declined");
    const replyMs = answered.map((l) => Math.max(0, l.decidedAt! - l.requestedAt));
    const returned = loanRows.filter((l) => l.status === "returned" && l.returnedAt !== undefined);
    const onTime = returned.filter((l) => todayUtc(l.returnedAt!) <= l.endDate);

    const borrowCounts = new Map<Id<"tools">, number>();
    for (const l of loanRows) {
      if (l.status === "approved" || l.status === "returned") {
        borrowCounts.set(l.toolId, (borrowCounts.get(l.toolId) ?? 0) + 1);
      }
    }
    const ranked = await Promise.all(
      [...borrowCounts.entries()].map(async ([toolId, count]) => ({ tool: await ctx.db.get(toolId), count })),
    );
    const mostBorrowed = await Promise.all(
      ranked
        .filter((r): r is { tool: Doc<"tools">; count: number } => r.tool !== null)
        .sort((a, b) => b.count - a.count || a.tool.name.localeCompare(b.tool.name))
        .slice(0, TOP_TOOLS)
        .map(async ({ tool, count }) => ({
          id: tool._id,
          name: tool.name,
          category: tool.category,
          photoUrl: await toolPhotoUrl(ctx, tool),
          removed: tool.listingStatus === "removed",
          timesBorrowed: count,
        })),
    );

    return {
      capped,
      neighbours: {
        total: people.length,
        newLast7Days: people.filter((u) => memberSince(u) > now - WEEK_MS).length,
      },
      listings: {
        total: listings.length,
        byCategory: [...byCategory.entries()]
          .map(([category, count]) => ({ category, count }))
          .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category)),
      },
      requests: {
        last7Days: loanRows.filter((l) => l.requestedAt > now - WEEK_MS).length,
        last30Days: loanRows.filter((l) => l.requestedAt > now - 30 * DAY_MS).length,
        weekly: weekly.map(({ start, count }) => ({ weekStart: start, count })),
      },
      approval: { approved: approved.length, answered: answered.length },
      replyTime: {
        averageMs: replyMs.length ? Math.round(replyMs.reduce((s, ms) => s + ms, 0) / replyMs.length) : null,
        answered: replyMs.length,
      },
      returns: { onTime: onTime.length, returned: returned.length },
      mostBorrowed,
    };
  },
});
