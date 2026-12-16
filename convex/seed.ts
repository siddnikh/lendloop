import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id, TableNames } from "./_generated/dataModel";
import { env, internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { writeAudit } from "./lib/audit";
import { addDays, todayUtc } from "./lib/dates";
import { appError } from "./lib/errors";
import { profilePhotoUrl } from "./lib/profile";
import { cleanSingleLine } from "./lib/sanitize";
import {
  FRESH_USER_KEY,
  SEED_LOAN_NOTIFICATIONS,
  SEED_LOANS,
  SEED_NOTIFICATIONS,
  SEED_PEOPLE,
  SEED_TOOLS,
  SEED_WATCHES,
  type LoanNotificationSeed,
  type LoanSeed,
  type SeedPerson,
} from "./lib/seedWorld";
import { loanEventCopy, loanLink, type LoanEvent } from "./notifications";

// Demo data for reviewers, run from scripts/seed-demo.ts. Rows are inserted directly rather
// than through the public mutations so nothing is enqueued for n8n and Discord stays quiet.

const DAY_MS = 86_400_000;

async function findRecord(ctx: QueryCtx, key: string) {
  return ctx.db
    .query("seedRecords")
    .withIndex("by_key", (q) => q.eq("key", key))
    .unique();
}

async function claim(ctx: MutationCtx, key: string, targetTable: TableNames, targetId: string) {
  await ctx.db.insert("seedRecords", { key, targetTable, targetId, createdAt: Date.now() });
  await writeAudit(ctx, {
    actorId: null,
    action: `seed.${targetTable}`,
    targetTable,
    targetId,
    details: { key },
  });
}

// Must match the tokenIdentifier Convex derives from a Clerk token (`${iss}|${sub}`), or the
// reviewer's first sign-in would create a second, empty users row.
export function tokenIdentifierFor(clerkUserId: string): string {
  const issuer = (env.CLERK_JWT_ISSUER_DOMAIN ?? "").replace(/\/+$/, "");
  if (!issuer) throw appError("INVALID_INPUT", "CLERK_JWT_ISSUER_DOMAIN is not set.");
  return `${issuer}|${clerkUserId}`;
}

// The fresh reviewer is registered once; the reset functions only ever act on that row.
async function registerFresh(ctx: MutationCtx, id: Id<"users">) {
  const record = await findRecord(ctx, FRESH_USER_KEY);
  if (!record) {
    await claim(ctx, FRESH_USER_KEY, "users", id);
    return;
  }
  if (record.targetId !== id) {
    throw appError("CONFLICT", "A different user is already registered as the fresh reviewer account.");
  }
}

export const upsertUser = internalMutation({
  // `fresh` marks the brand-new reviewer account: welcomed at first sign-in, reset nightly.
  args: { clerkUserId: v.string(), firstName: v.string(), fresh: v.optional(v.boolean()) },
  handler: async (ctx, { clerkUserId, firstName, fresh }): Promise<{ id: Id<"users">; created: boolean; firstName: string }> => {
    const tokenIdentifier = tokenIdentifierFor(clerkUserId);
    const existing = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", tokenIdentifier))
      .unique();
    if (existing) {
      if (fresh) await registerFresh(ctx, existing._id);
      return { id: existing._id, created: false, firstName: existing.firstName };
    }

    // No index on clerkUserId; the users table is small and this only runs from the seed script.
    const sameClerkUser = (await ctx.db.query("users").collect()).find((u) => u.clerkUserId === clerkUserId);
    if (sameClerkUser) {
      throw appError(
        "CONFLICT",
        "A user row for this Clerk user exists with a different issuer. Check CLERK_JWT_ISSUER_DOMAIN before seeding.",
      );
    }

    const now = Date.now();
    const name = cleanSingleLine(firstName).slice(0, 40) || "Neighbour";
    const id = await ctx.db.insert("users", {
      tokenIdentifier,
      clerkUserId,
      firstName: name,
      // ensureCurrent recomputes the role from the verified email at sign-in.
      role: "user",
      trustedLender: false,
      createdAt: now,
      lastSeenAt: now,
      ...(fresh && { welcomePending: true }),
    });
    await claim(ctx, `user:${clerkUserId}`, "users", id);
    if (fresh) await registerFresh(ctx, id);
    return { id, created: true, firstName: name };
  },
});

// Profile details Clerk or the demo story own: an uploaded photo copied from Clerk, and a
// backdated "Member since" for demo neighbours. Re-running with the same values changes nothing.
export const setProfile = internalMutation({
  args: { userId: v.id("users"), imageUrl: v.optional(v.string()), memberSince: v.optional(v.number()) },
  handler: async (ctx, args): Promise<{ imageUrl: boolean; memberSince: boolean }> => {
    const user = await ctx.db.get(args.userId);
    if (!user) throw appError("NOT_FOUND", "No user with that id.");
    const imageUrl = args.imageUrl === undefined ? undefined : profilePhotoUrl(args.imageUrl);
    if (args.imageUrl !== undefined && !imageUrl) {
      throw appError("INVALID_INPUT", "Only an uploaded Clerk photo (img.clerk.com) can be used.");
    }
    const patch: Partial<Doc<"users">> = {};
    if (imageUrl && imageUrl !== user.imageUrl) patch.imageUrl = imageUrl;
    if (args.memberSince !== undefined && args.memberSince !== user.memberSince) patch.memberSince = args.memberSince;
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(user._id, patch);
      await writeAudit(ctx, {
        actorId: null,
        action: "seed.profile",
        targetTable: "users",
        targetId: user._id,
        details: { imageUrl: "imageUrl" in patch, memberSince: "memberSince" in patch },
      });
    }
    return { imageUrl: "imageUrl" in patch, memberSince: "memberSince" in patch };
  },
});

const peopleValidator = v.object(
  Object.fromEntries(SEED_PEOPLE.map((p) => [p, v.id("users")])) as Record<SeedPerson, ReturnType<typeof v.id<"users">>>,
);

type Summary = {
  created: { tools: number; loans: number; watches: number; notifications: number; automationEvents: number };
  existing: number;
  skipped: string[];
};

function loanFields(seed: LoanSeed, now: number, decider: Id<"users">, borrower: Id<"users">) {
  const at = (daysAgo: number) => Math.round(now - daysAgo * DAY_MS);
  switch (seed.status) {
    case "requested":
      return {};
    case "approved":
      return { decidedAt: at(seed.decidedDaysAgo), decidedBy: decider };
    case "returned":
      return {
        decidedAt: at(seed.decidedDaysAgo),
        decidedBy: decider,
        returnedAt: at(seed.returnedDaysAgo),
        returnedBy: decider,
      };
    case "declined":
      return { decidedAt: at(seed.decidedDaysAgo), decidedBy: decider, declineReason: seed.declineReason };
    case "cancelled":
      return { cancelledAt: at(seed.cancelledDaysAgo), cancelledBy: borrower, cancelReason: "borrower" as const };
  }
}

export const run = internalMutation({
  args: { people: peopleValidator },
  handler: async (ctx, { people }): Promise<Summary> => {
    for (const person of SEED_PEOPLE) {
      if (!(await ctx.db.get(people[person]))) {
        throw appError("NOT_FOUND", `No users row for ${person}. Run the user upserts first.`);
      }
    }
    const now = Date.now();
    const today = todayUtc(now);
    const at = (daysAgo: number) => Math.round(now - daysAgo * DAY_MS);
    const summary: Summary = {
      created: { tools: 0, loans: 0, watches: 0, notifications: 0, automationEvents: 0 },
      existing: 0,
      skipped: [],
    };

    const toolIds = new Map<string, Id<"tools">>();
    const toolNames = new Map<string, string>();
    for (const seed of SEED_TOOLS) {
      const key = `tool:${seed.key}`;
      const record = await findRecord(ctx, key);
      if (record) {
        const id = ctx.db.normalizeId("tools", record.targetId);
        if (id) {
          toolIds.set(seed.key, id);
          toolNames.set(seed.key, (await ctx.db.get(id))?.name ?? seed.name);
        }
        summary.existing++;
        continue;
      }
      const ownerId = people[seed.owner];
      // A listing the owner made themselves with the same name is left alone, and so is
      // everything the seed would have hung off it.
      const own = await ctx.db
        .query("tools")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId).eq("listingStatus", "active"))
        .collect();
      if (own.some((t) => t.name.trim().toLowerCase() === seed.name.toLowerCase())) {
        summary.skipped.push(`${key} (owner already has a listing with this name)`);
        continue;
      }
      const createdAt = at(seed.createdDaysAgo);
      const id = await ctx.db.insert("tools", {
        ownerId,
        name: seed.name,
        category: seed.category,
        condition: seed.condition,
        description: seed.description,
        listingStatus: seed.removed ? "removed" : "active",
        ...(seed.removed && {
          removedAt: at(seed.removed.daysAgo),
          removedBy: people.jordan,
          removalReason: "admin_removed" as const,
          removalNote: seed.removed.note,
        }),
        createdAt,
        updatedAt: seed.removed ? at(seed.removed.daysAgo) : createdAt,
      });
      await claim(ctx, key, "tools", id);
      toolIds.set(seed.key, id);
      toolNames.set(seed.key, seed.name);
      summary.created.tools++;
    }

    const loanIds = new Map<string, Id<"loans">>();
    for (const seed of SEED_LOANS) {
      const key = `loan:${seed.key}`;
      const record = await findRecord(ctx, key);
      if (record) {
        const id = ctx.db.normalizeId("loans", record.targetId);
        if (id) loanIds.set(seed.key, id);
        summary.existing++;
        continue;
      }
      const toolId = toolIds.get(seed.tool);
      const tool = toolId ? await ctx.db.get(toolId) : null;
      if (!tool) {
        summary.skipped.push(`${key} (its listing was not seeded)`);
        continue;
      }
      const borrowerId = people[seed.borrower];
      const id = await ctx.db.insert("loans", {
        toolId: tool._id,
        ownerId: tool.ownerId,
        borrowerId,
        startDate: addDays(today, seed.start),
        endDate: addDays(today, seed.end),
        note: seed.note,
        status: seed.status,
        requestedAt: at(seed.requestedDaysAgo),
        ...loanFields(seed, now, tool.ownerId, borrowerId),
      });
      await claim(ctx, key, "loans", id);
      loanIds.set(seed.key, id);
      summary.created.loans++;
    }

    for (const seed of SEED_WATCHES) {
      const key = `watch:${seed.key}`;
      if (await findRecord(ctx, key)) {
        summary.existing++;
        continue;
      }
      const toolId = toolIds.get(seed.tool);
      const userId = people[seed.user];
      if (!toolId) {
        summary.skipped.push(`${key} (its listing was not seeded)`);
        continue;
      }
      const mine = await ctx.db
        .query("toolWatches")
        .withIndex("by_user_tool", (q) => q.eq("userId", userId).eq("toolId", toolId))
        .unique();
      if (mine) {
        summary.skipped.push(`${key} (already watching)`);
        continue;
      }
      const id = await ctx.db.insert("toolWatches", {
        toolId,
        userId,
        createdAt: at(seed.createdDaysAgo),
        notifiedAt: seed.notifiedDaysAgo === undefined ? undefined : at(seed.notifiedDaysAgo),
      });
      await claim(ctx, key, "toolWatches", id);
      summary.created.watches++;
    }

    for (const seed of SEED_NOTIFICATIONS) {
      const key = `notification:${seed.key}`;
      if (await findRecord(ctx, key)) {
        summary.existing++;
        continue;
      }
      const toolId = toolIds.get(seed.tool);
      if (!toolId) {
        summary.skipped.push(`${key} (its listing was not seeded)`);
        continue;
      }
      const id = await ctx.db.insert("notifications", {
        userId: people[seed.user],
        kind: "tool_available",
        toolId,
        title: `${toolNames.get(seed.tool)} is free again`,
        body: "You asked to hear when it’s back. It’s open for requests now.",
        link: `/tools/${toolId}`,
        createdAt: at(seed.createdDaysAgo),
        readAt: seed.readDaysAgo === undefined ? undefined : at(seed.readDaysAgo),
      });
      await claim(ctx, key, "notifications", id);
      summary.created.notifications++;
    }

    // Built from each loan as it is now, not from the seed definition: on a deployment that was
    // seeded earlier, reviewers have since approved, declined and returned things.
    for (const seed of SEED_LOAN_NOTIFICATIONS) {
      const key = `notification:${seed.key}`;
      if (await findRecord(ctx, key)) {
        summary.existing++;
        continue;
      }
      const loanId = loanIds.get(seed.loan);
      const loan = loanId ? await ctx.db.get(loanId) : null;
      if (!loan) {
        summary.skipped.push(`${key} (its loan was not seeded)`);
        continue;
      }
      const note = seededLoanNotification(seed, loan, now);
      if (!note) {
        summary.skipped.push(`${key} (the loan is no longer in that state)`);
        continue;
      }
      const [owner, borrower, tool] = await Promise.all([
        ctx.db.get(loan.ownerId),
        ctx.db.get(loan.borrowerId),
        ctx.db.get(loan.toolId),
      ]);
      const copy = loanEventCopy(note.event, {
        owner: owner?.firstName ?? "The lender",
        borrower: borrower?.firstName ?? "A neighbour",
        tool: tool?.name ?? "tool",
      });
      const id = await ctx.db.insert("notifications", {
        userId: seed.kind === "loan_requested" ? loan.ownerId : loan.borrowerId,
        kind: seed.kind,
        toolId: loan.toolId,
        loanId: loan._id,
        link: loanLink(loan._id),
        ...copy,
        createdAt: note.createdAt,
        readAt: note.readAt,
      });
      await claim(ctx, key, "notifications", id);
      summary.created.notifications++;
    }

    // Delivery history, so the activity on each loan and the admin "Last automation" column
    // look like a deployment that has been running. Inserted directly: nothing is enqueued.
    for (const seed of SEED_LOANS) {
      const loanId = loanIds.get(seed.key);
      const loan = loanId ? await ctx.db.get(loanId) : null;
      if (!loan) continue;
      for (const event of automationHistory(loan, now)) {
        const key = `automation:${seed.key}:${event.stage}`;
        if (await findRecord(ctx, key)) {
          summary.existing++;
          continue;
        }
        const id = await ctx.db.insert("automationEvents", {
          idempotencyKey: `seed:${seed.key}:${event.stage}`,
          kind: event.kind,
          status: "sent",
          channel: "discord",
          loanId: loan._id,
          workflow: event.kind === "reminder" ? "overdue-reminders" : "request-notifications",
          occurredAt: event.at,
          updatedAt: event.at,
        });
        await claim(ctx, key, "automationEvents", id);
        summary.created.automationEvents++;
      }
    }

    return summary;
  },
});

const MINUTE_MS = 60_000;
const REMINDER_HOUR_MS = 9 * 3_600_000;

// The loan_* notification the mutations would have written, timed from the loan's own
// timestamps, or null when the loan never reached that state. A request that has been
// answered or withdrawn counts as read: the lender has clearly seen it.
export function seededLoanNotification(
  seed: LoanNotificationSeed,
  loan: Doc<"loans">,
  now: number,
): { event: LoanEvent; createdAt: number; readAt?: number } | null {
  const readAt = (createdAt: number, readHint?: number) =>
    seed.read ? Math.min(now, Math.max(createdAt + MINUTE_MS, readHint ?? createdAt + 30 * MINUTE_MS)) : readHint;
  switch (seed.kind) {
    case "loan_requested": {
      const createdAt = loan.requestedAt + MINUTE_MS;
      const answeredAt = loan.status === "requested" ? undefined : (loan.decidedAt ?? loan.cancelledAt ?? now);
      return { event: { kind: seed.kind }, createdAt, readAt: readAt(createdAt, answeredAt) };
    }
    case "loan_approved": {
      const approved = loan.status === "approved" || loan.status === "returned" || (loan.status === "cancelled" && loan.decidedAt !== undefined);
      if (!approved || loan.decidedAt === undefined) return null;
      const createdAt = loan.decidedAt + MINUTE_MS;
      return { event: { kind: seed.kind }, createdAt, readAt: readAt(createdAt) };
    }
    case "loan_declined": {
      if (loan.status !== "declined" || loan.decidedAt === undefined) return null;
      const createdAt = loan.decidedAt + MINUTE_MS;
      return { event: { kind: seed.kind, reason: loan.declineReason }, createdAt, readAt: readAt(createdAt) };
    }
    case "loan_returned": {
      if (loan.status !== "returned" || loan.returnedAt === undefined) return null;
      const createdAt = loan.returnedAt + MINUTE_MS;
      return { event: { kind: seed.kind }, createdAt, readAt: readAt(createdAt) };
    }
  }
}

type SeedAutomation = { stage: string; kind: "notification" | "reminder"; at: number };

// One "notification sent" a minute after each transition the loan actually went through (an
// expired request sends nothing), and for a loan that is overdue right now up to three of the
// daily 09:00 UTC reminders from before today; today's is left to the real workflow.
export function automationHistory(loan: Doc<"loans">, now: number): SeedAutomation[] {
  const out: SeedAutomation[] = [{ stage: "requested", kind: "notification", at: loan.requestedAt + MINUTE_MS }];
  if (loan.decidedAt !== undefined) {
    out.push({ stage: loan.status === "declined" ? "declined" : "approved", kind: "notification", at: loan.decidedAt + MINUTE_MS });
  }
  if (loan.status === "cancelled" && loan.cancelledAt !== undefined && loan.cancelReason !== "expired") {
    out.push({ stage: "cancelled", kind: "notification", at: loan.cancelledAt + MINUTE_MS });
  }
  if (loan.status === "returned" && loan.returnedAt !== undefined) {
    out.push({ stage: "returned", kind: "notification", at: loan.returnedAt + MINUTE_MS });
  }
  const today = todayUtc(now);
  if (loan.status === "approved" && loan.endDate < today) {
    for (let d = 1; d <= 3; d++) {
      const day = addDays(today, -d);
      if (day <= loan.endDate) break;
      out.push({ stage: `reminder-${day}`, kind: "reminder", at: Date.parse(`${day}T00:00:00.000Z`) + REMINDER_HOUR_MS });
    }
  }
  return out.filter((e) => e.at <= now + MINUTE_MS).map((e) => ({ ...e, at: Math.min(e.at, now) }));
}

export const toolsWithoutPhotos = internalQuery({
  args: {},
  handler: async (ctx): Promise<{ seedKey: string; toolId: Id<"tools"> }[]> => {
    const out: { seedKey: string; toolId: Id<"tools"> }[] = [];
    for (const seed of SEED_TOOLS) {
      const record = await findRecord(ctx, `tool:${seed.key}`);
      const id = record && ctx.db.normalizeId("tools", record.targetId);
      const tool: Doc<"tools"> | null = id ? await ctx.db.get(id) : null;
      if (tool && !tool.photoStorageId) {
        out.push({ seedKey: seed.key, toolId: tool._id });
      }
    }
    return out;
  },
});

const RESET_BUDGET = 2_000;

const ONBOARDING_RESET = {
  welcomePending: true,
  welcomedAt: undefined,
  tourCompletedAt: undefined,
  tourSkippedAt: undefined,
  checklistDismissedAt: undefined,
} as const;

class Wiper {
  deleted = 0;
  constructor(private ctx: MutationCtx) {}

  get exhausted() {
    return this.deleted >= RESET_BUDGET;
  }

  // Rows can be reached twice (Riya's own notification about a loan on her tool), so a row
  // already gone is skipped rather than deleted again.
  async row(id: Id<TableNames>) {
    if (!(await this.ctx.db.get(id))) return;
    await this.ctx.db.delete(id);
    this.deleted++;
  }

  // A loan and everything that points at it, so nobody's bell or activity links to a 404.
  async loan(loan: Doc<"loans">) {
    const { db } = this.ctx;
    for (const n of await db.query("notifications").withIndex("by_loan", (q) => q.eq("loanId", loan._id)).collect()) {
      await this.row(n._id);
    }
    for (const e of await db.query("automationEvents").withIndex("by_loan", (q) => q.eq("loanId", loan._id)).collect()) {
      await this.row(e._id);
    }
    await this.row(loan._id);
  }

  async tool(tool: Doc<"tools">) {
    const { db, storage } = this.ctx;
    for (const loan of await db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", tool._id)).collect()) {
      await this.loan(loan);
    }
    for (const w of await db.query("toolWatches").withIndex("by_tool_notified", (q) => q.eq("toolId", tool._id)).collect()) {
      await this.row(w._id);
    }
    for (const n of await db.query("notifications").withIndex("by_tool", (q) => q.eq("toolId", tool._id)).collect()) {
      await this.row(n._id);
    }
    if (tool.photoStorageId && (await db.system.get(tool.photoStorageId))) await storage.delete(tool.photoStorageId);
    await this.row(tool._id);
  }
}

async function freshUserId(ctx: QueryCtx): Promise<Id<"users"> | null> {
  const record = await findRecord(ctx, FRESH_USER_KEY);
  return record ? ctx.db.normalizeId("users", record.targetId) : null;
}

// Wipes the fresh reviewer account back to a brand-new state: listings (with their loans,
// watchers and photos), loans as a borrower, watches, notifications and onboarding progress.
// Only ever touches the registered fresh account; any other user id is refused. Run daily by
// crons.ts with no arguments. Outbox rows already queued for deleted loans are left to deliver
// or expire; nothing new is enqueued.
export const resetFresh = internalMutation({
  args: { userId: v.optional(v.id("users")) },
  handler: async (ctx, { userId }): Promise<{ reset: boolean; deleted: number; more: boolean }> => {
    const freshId = await freshUserId(ctx);
    if (userId !== undefined && userId !== freshId) {
      throw appError("FORBIDDEN", "Only the fresh reviewer account can be reset.");
    }
    const user = freshId ? await ctx.db.get(freshId) : null;
    if (!user) return { reset: false, deleted: 0, more: false };

    const wipe = new Wiper(ctx);
    const units: (() => Promise<void>)[] = [];
    for (const tool of await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", user._id)).collect()) {
      units.push(() => wipe.tool(tool));
    }
    for (const loan of await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", user._id)).collect()) {
      units.push(() => wipe.loan(loan));
    }
    for (const w of await ctx.db.query("toolWatches").withIndex("by_user_notified", (q) => q.eq("userId", user._id)).collect()) {
      units.push(() => wipe.row(w._id));
    }
    for (const n of await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", user._id)).collect()) {
      units.push(() => wipe.row(n._id));
    }
    for (const g of await ctx.db.query("photoUploadGrants").withIndex("by_user", (q) => q.eq("userId", user._id)).collect()) {
      units.push(() => wipe.row(g._id));
    }

    for (const unit of units) {
      if (wipe.exhausted) {
        await ctx.scheduler.runAfter(0, internal.seed.resetFresh, { userId: user._id });
        return { reset: false, deleted: wipe.deleted, more: true };
      }
      await unit();
    }
    await ctx.db.patch(user._id, ONBOARDING_RESET);
    await writeAudit(ctx, {
      actorId: null,
      action: "seed.reset_fresh",
      targetTable: "users",
      targetId: user._id,
      details: { deleted: wipe.deleted },
    });
    return { reset: true, deleted: wipe.deleted, more: false };
  },
});

// Replays onboarding for any user: the welcome notification comes again at their next sign-in,
// the tour starts again and the first steps checklist comes back. Their data is untouched.
export const resetOnboarding = internalMutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }): Promise<{ removedWelcomes: number }> => {
    const user = await ctx.db.get(userId);
    if (!user) throw appError("NOT_FOUND", "No user with that id.");
    const welcomes = (
      await ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", userId)).collect()
    ).filter((n) => n.kind === "welcome");
    for (const n of welcomes) await ctx.db.delete(n._id);
    await ctx.db.patch(userId, ONBOARDING_RESET);
    await writeAudit(ctx, {
      actorId: null,
      action: "seed.reset_onboarding",
      targetTable: "users",
      targetId: userId,
    });
    return { removedWelcomes: welcomes.length };
  },
});

// One-off cleanup for the live demo: removes a leftover removed test listing (only when it is
// removed and has no loans), and moves seeded returns onto their end date so on-time stats read
// true. The alex-mixer loan stays a day late on purpose, so the demo still has one late return.
export const repairDemo = internalMutation({
  args: { removeToolId: v.optional(v.id("tools")) },
  handler: async (ctx, { removeToolId }) => {
    let removedTool = false;
    if (removeToolId) {
      const tool = await ctx.db.get(removeToolId);
      const loans = await ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", removeToolId)).take(1);
      if (tool && tool.listingStatus === "removed" && loans.length === 0) {
        await new Wiper(ctx).tool(tool);
        await writeAudit(ctx, { actorId: null, action: "seed.repair_remove_tool", targetTable: "tools", targetId: removeToolId, details: {} });
        removedTool = true;
      }
    }
    let moved = 0;
    for (const seed of SEED_LOANS) {
      if (seed.status !== "returned" || seed.key === "alex-mixer-returned") continue;
      const record = await findRecord(ctx, `loan:${seed.key}`);
      if (!record) continue;
      const loan = await ctx.db.get(record.targetId as Id<"loans">);
      if (!loan || loan.status !== "returned" || loan.returnedAt === undefined) continue;
      if (todayUtc(loan.returnedAt) <= loan.endDate) continue;
      const onEndDay = Date.parse(`${loan.endDate}T16:00:00Z`);
      await ctx.db.patch(loan._id, { returnedAt: onEndDay });
      moved++;
    }
    return { removedTool, moved };
  },
});
