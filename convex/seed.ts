import { v } from "convex/values";
import type { Doc, Id, TableNames } from "./_generated/dataModel";
import { env, internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { writeAudit } from "./lib/audit";
import { addDays, todayUtc } from "./lib/dates";
import { appError } from "./lib/errors";
import { cleanSingleLine } from "./lib/sanitize";
import {
  SEED_LOANS,
  SEED_NOTIFICATIONS,
  SEED_PEOPLE,
  SEED_TOOLS,
  SEED_WATCHES,
  type LoanSeed,
  type SeedPerson,
} from "./lib/seedWorld";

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

export const upsertUser = internalMutation({
  args: { clerkUserId: v.string(), firstName: v.string() },
  handler: async (ctx, { clerkUserId, firstName }): Promise<{ id: Id<"users">; created: boolean; firstName: string }> => {
    const tokenIdentifier = tokenIdentifierFor(clerkUserId);
    const existing = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", tokenIdentifier))
      .unique();
    if (existing) return { id: existing._id, created: false, firstName: existing.firstName };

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
    });
    await claim(ctx, `user:${clerkUserId}`, "users", id);
    return { id, created: true, firstName: name };
  },
});

const peopleValidator = v.object(
  Object.fromEntries(SEED_PEOPLE.map((p) => [p, v.id("users")])) as Record<SeedPerson, ReturnType<typeof v.id<"users">>>,
);

type Summary = {
  created: { tools: number; loans: number; watches: number; notifications: number };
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
      created: { tools: 0, loans: 0, watches: 0, notifications: 0 },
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

    for (const seed of SEED_LOANS) {
      const key = `loan:${seed.key}`;
      if (await findRecord(ctx, key)) {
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
        body: "You asked to hear when it's back. Pick your dates before someone else does.",
        link: `/tools/${toolId}`,
        createdAt: at(seed.createdDaysAgo),
        readAt: seed.readDaysAgo === undefined ? undefined : at(seed.readDaysAgo),
      });
      await claim(ctx, key, "notifications", id);
      summary.created.notifications++;
    }

    return summary;
  },
});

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
