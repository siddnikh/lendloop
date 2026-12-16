import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
// eslint-disable-next-line no-restricted-imports -- listPublic is the one unauthenticated query here.
import { internalMutation, query, type MutationCtx } from "./_generated/server";
import { writeAudit } from "./lib/audit";
import { requireToolOwner } from "./lib/auth";
import { isExpiredRequest, todayUtc } from "./lib/dates";
import { appError } from "./lib/errors";
import { userMutation, userQuery } from "./lib/functions";
import { grantUploadUrl, requirePhoto, setToolPhoto } from "./lib/photos";
import { cleanSingleLine, cleanText, requireLength } from "./lib/sanitize";
import {
  approvedLoans,
  blockedRangesFrom,
  currentDay,
  toLoanView,
  toToolCard,
  toolPhotoUrl,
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

export type PublicToolCard = { name: string; category: Category; photoUrl: string | null };

export const listPublic = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }): Promise<PublicToolCard[]> => {
    const today = await currentDay(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status_category", (q) =>
        category
          ? q.eq("listingStatus", "active").eq("category", category)
          : q.eq("listingStatus", "active"),
      )
      .order("desc")
      .take(PUBLIC_LIMIT);
    const out: PublicToolCard[] = [];
    for (const tool of tools) {
      const ranges = await upcomingApprovedRanges(ctx, tool._id, today);
      if (availabilityFrom(ranges, today) === "on_loan") continue;
      out.push({ name: tool.name, category: tool.category, photoUrl: await toolPhotoUrl(ctx, tool) });
    }
    return out;
  },
});

export const list = userQuery({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }): Promise<ToolCard[]> => {
    const today = await currentDay(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status_category", (q) =>
        category
          ? q.eq("listingStatus", "active").eq("category", category)
          : q.eq("listingStatus", "active"),
      )
      .order("desc")
      .take(PUBLIC_LIMIT);
    return Promise.all(tools.map((t) => toToolCard(ctx, t, ctx.user._id, today)));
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
    const today = await currentDay(ctx);
    const card = await toToolCard(ctx, tool, ctx.user._id, today);
    const open =
      myLoans.find((l) => l.status === "requested" && !isExpiredRequest(l, today)) ?? null;
    return {
      ...card,
      removed,
      bookedRanges: await upcomingApprovedRanges(ctx, toolId, today),
      blockedRanges: blockedRangesFrom(await approvedLoans(ctx, toolId), myLoans, today),
      myOpenRequest: open ? await toLoanView(ctx, open, ctx.user._id, { today }) : null,
    };
  },
});

export const listMine = userQuery({
  args: {},
  handler: async (ctx): Promise<MyToolCard[]> => {
    const today = await currentDay(ctx);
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
          ...(await toToolCard(ctx, tool, ctx.user._id, today)),
          pendingRequestCount: pending.filter((l) => !isExpiredRequest(l, today)).length,
        };
      }),
    );
  },
});

// Any signed-in user may ask: they are about to become an owner when they list a tool.
export const generatePhotoUploadUrl = userMutation({
  args: {},
  handler: async (ctx): Promise<string> => grantUploadUrl(ctx, ctx.user._id),
});

export const create = userMutation({
  args: {
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    photoStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args): Promise<Id<"tools">> => {
    const name = validName(args.name);
    const description = validDescription(args.description);
    const photoStorageId =
      args.photoStorageId === undefined ? undefined : await requirePhoto(ctx, args.photoStorageId);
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
      photoStorageId,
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
    photoStorageId: v.optional(v.union(v.id("_storage"), v.null())),
  },
  handler: async (ctx, { toolId, photoStorageId, ...fields }): Promise<null> => {
    const tool = await requireToolOwner(ctx, ctx.user, toolId);
    if (photoStorageId !== undefined) await setToolPhoto(ctx, tool, photoStorageId);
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
      details: {
        fields: [...Object.keys(fields), ...(photoStorageId === undefined ? [] : ["photoStorageId"])]
          .sort()
          .join(","),
      },
    });
    return null;
  },
});

// For seed scripts (`convex run`): no user is involved, so these are internal only.
export const generatePhotoUploadUrlInternal = internalMutation({
  args: {},
  handler: async (ctx): Promise<string> => ctx.storage.generateUploadUrl(),
});

export const attachPhotoInternal = internalMutation({
  args: { toolId: v.id("tools"), storageId: v.union(v.id("_storage"), v.null()) },
  handler: async (ctx, { toolId, storageId }): Promise<null> => {
    const tool = await ctx.db.get(toolId);
    if (!tool) throw appError("NOT_FOUND", "That tool doesn't exist.");
    await setToolPhoto(ctx, tool, storageId);
    await writeAudit(ctx, {
      actorId: null,
      action: "tool.photo_seed",
      targetTable: "tools",
      targetId: toolId,
    });
    return null;
  },
});

// A loan that has already started stays approved: the tool is with the borrower and still has
// to come back and be marked returned.
export async function cancelOpenLoansForRemovedTool(
  ctx: MutationCtx,
  tool: Doc<"tools">,
  actorId: Id<"users">,
  opts: { includeFutureBookings: boolean },
) {
  const pending = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", tool._id).eq("status", "requested"))
    .collect();
  const today = todayUtc();
  const future = opts.includeFutureBookings
    ? (
        await ctx.db
          .query("loans")
          .withIndex("by_tool", (q) => q.eq("toolId", tool._id).eq("status", "approved"))
          .collect()
      ).filter((l) => l.startDate > today)
    : [];
  const now = Date.now();
  for (const loan of [...pending, ...future]) {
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
      details: { from: loan.status },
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
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId).eq("status", "approved"))
      .collect();
    const today = todayUtc();
    if (approved.some((l) => l.startDate <= today)) {
      throw appError("CONFLICT", "This tool is out on loan. Mark it returned first.");
    }
    if (approved.length > 0) {
      throw appError(
        "CONFLICT",
        "This tool has an upcoming booking. Cancel the booking from Incoming Requests first.",
      );
    }
    await ctx.db.patch(toolId, {
      listingStatus: "removed",
      removedAt: Date.now(),
      removedBy: ctx.user._id,
      removalReason: "owner_deleted",
      updatedAt: Date.now(),
    });
    await cancelOpenLoansForRemovedTool(ctx, tool, ctx.user._id, { includeFutureBookings: false });
    await writeAudit(ctx, {
      actorId: ctx.user._id,
      action: "tool.delete",
      targetTable: "tools",
      targetId: toolId,
    });
    return null;
  },
});
