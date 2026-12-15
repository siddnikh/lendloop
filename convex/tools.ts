/* eslint-disable no-restricted-imports */
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { query, type MutationCtx } from "./_generated/server";
import { writeAudit } from "./lib/audit";
import { requireToolOwner } from "./lib/auth";
import { todayUtc } from "./lib/dates";
import { appError } from "./lib/errors";
import { userMutation, userQuery } from "./lib/functions";
import { cleanSingleLine, cleanText, requireLength } from "./lib/sanitize";
import {
  toLoanView,
  toToolCard,
  upcomingApprovedRanges,
  availabilityFrom,
  type Category,
  type MyToolCard,
  type ToolCard,
  type ToolDetail,
} from "./lib/views";
import { enqueue } from "./outbox";
import { categoryValidator, conditionValidator } from "./schema";

export const MAX_ACTIVE_LISTINGS = 50;
const PUBLIC_LIMIT = 200;

function validName(name: string) {
  return requireLength(cleanSingleLine(name), "Name", 2, 60);
}

function validDescription(description: string) {
  return requireLength(cleanText(description), "Description", 0, 500);
}

export const listPublic = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }): Promise<{ name: string; category: Category }[]> => {
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status_category", (q) =>
        category
          ? q.eq("listingStatus", "active").eq("category", category)
          : q.eq("listingStatus", "active"),
      )
      .order("desc")
      .take(PUBLIC_LIMIT);
    const out: { name: string; category: Category }[] = [];
    for (const tool of tools) {
      const ranges = await upcomingApprovedRanges(ctx, tool._id);
      if (availabilityFrom(ranges, today) === "on_loan") continue;
      out.push({ name: tool.name, category: tool.category });
    }
    return out;
  },
});

export const list = userQuery({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }): Promise<ToolCard[]> => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status_category", (q) =>
        category
          ? q.eq("listingStatus", "active").eq("category", category)
          : q.eq("listingStatus", "active"),
      )
      .order("desc")
      .take(PUBLIC_LIMIT);
    return Promise.all(tools.map((t) => toToolCard(ctx, t, ctx.user._id)));
  },
});

export const get = userQuery({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }): Promise<ToolDetail> => {
    const tool = await ctx.db.get(toolId);
    if (!tool) throw appError("NOT_FOUND", "That tool doesn't exist.");
    const removed = tool.listingStatus === "removed";
    const myLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .filter((q) => q.eq(q.field("borrowerId"), ctx.user._id))
      .collect();
    if (removed && tool.ownerId !== ctx.user._id && myLoans.length === 0) {
      throw appError("NOT_FOUND", "That tool doesn't exist.");
    }
    const card = await toToolCard(ctx, tool, ctx.user._id);
    const open = myLoans.find((l) => l.status === "requested") ?? null;
    return {
      ...card,
      removed,
      bookedRanges: await upcomingApprovedRanges(ctx, toolId),
      myOpenRequest: open ? await toLoanView(ctx, open, ctx.user._id) : null,
    };
  },
});

export const listMine = userQuery({
  args: {},
  handler: async (ctx): Promise<MyToolCard[]> => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", ctx.user._id).eq("listingStatus", "active"))
      .order("desc")
      .collect();
    return Promise.all(
      tools.map(async (tool) => {
        const pending = await ctx.db
          .query("loans")
          .withIndex("by_tool", (q) => q.eq("toolId", tool._id).eq("status", "requested"))
          .collect();
        return {
          ...(await toToolCard(ctx, tool, ctx.user._id)),
          pendingRequestCount: pending.length,
        };
      }),
    );
  },
});

export const create = userMutation({
  args: {
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args): Promise<Id<"tools">> => {
    const name = validName(args.name);
    const description = validDescription(args.description);
    const active = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", ctx.user._id).eq("listingStatus", "active"))
      .take(MAX_ACTIVE_LISTINGS);
    if (active.length >= MAX_ACTIVE_LISTINGS) {
      throw appError("LIMIT", `You can have at most ${MAX_ACTIVE_LISTINGS} active listings.`);
    }
    const now = Date.now();
    const toolId = await ctx.db.insert("tools", {
      ownerId: ctx.user._id,
      name,
      category: args.category,
      condition: args.condition,
      description,
      listingStatus: "active",
      createdAt: now,
      updatedAt: now,
    });
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "tool.create",
      targetTable: "tools",
      targetId: toolId,
    });
    return toolId;
  },
});

export const update = userMutation({
  args: {
    toolId: v.id("tools"),
    name: v.optional(v.string()),
    category: v.optional(categoryValidator),
    condition: v.optional(conditionValidator),
    description: v.optional(v.string()),
  },
  handler: async (ctx, { toolId, ...fields }): Promise<null> => {
    await requireToolOwner(ctx, ctx.user, toolId);
    const patch: Partial<Doc<"tools">> = { updatedAt: Date.now() };
    if (fields.name !== undefined) patch.name = validName(fields.name);
    if (fields.description !== undefined) patch.description = validDescription(fields.description);
    if (fields.category !== undefined) patch.category = fields.category;
    if (fields.condition !== undefined) patch.condition = fields.condition;
    await ctx.db.patch(toolId, patch);
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "tool.update",
      targetTable: "tools",
      targetId: toolId,
      details: { fields: Object.keys(fields).sort().join(",") },
    });
    return null;
  },
});

export async function cancelPendingForRemovedTool(
  ctx: MutationCtx,
  tool: Doc<"tools">,
  actorId: Id<"users">,
) {
  const pending = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", tool._id).eq("status", "requested"))
    .collect();
  const now = Date.now();
  for (const loan of pending) {
    await ctx.db.patch(loan._id, {
      status: "cancelled",
      cancelledAt: now,
      cancelledBy: actorId,
      cancelReason: "listing_removed",
    });
    await writeAudit(ctx, {
      actorId,
      action: "loan.cancel_listing_removed",
      targetTable: "loans",
      targetId: loan._id,
    });
    await enqueue(ctx, {
      type: "loan.cancelled",
      loan: { ...loan, status: "cancelled" },
      toolName: tool.name,
      recipientRole: "borrower",
    });
  }
}

export const remove = userMutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }): Promise<null> => {
    const tool = await requireToolOwner(ctx, ctx.user, toolId);
    const active = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId).eq("status", "approved"))
      .first();
    if (active) {
      throw appError(
        "CONFLICT",
        "This tool is out on loan or booked. Mark it returned or cancel the booking first.",
      );
    }
    await ctx.db.patch(toolId, {
      listingStatus: "removed",
      removedAt: Date.now(),
      removedBy: ctx.user._id,
      removalReason: "owner_deleted",
      updatedAt: Date.now(),
    });
    await cancelPendingForRemovedTool(ctx, tool, ctx.user._id);
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "tool.delete",
      targetTable: "tools",
      targetId: toolId,
    });
    return null;
  },
});
