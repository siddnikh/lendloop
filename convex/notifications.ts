import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { appError } from "./lib/errors";
import { userMutation, userQuery } from "./lib/functions";
import type { NotificationView } from "./lib/views";

const LIST_LIMIT = 30;
export const UNREAD_COUNT_CAP = 100;
const MARK_ALL_BATCH = 200;

function toNotificationView(n: Doc<"notifications">): NotificationView {
  return {
    id: n._id,
    kind: n.kind,
    toolId: n.toolId,
    title: n.title,
    body: n.body,
    link: n.link,
    createdAt: n.createdAt,
    readAt: n.readAt ?? null,
  };
}

export const listMine = userQuery({
  args: {},
  handler: async (ctx): Promise<NotificationView[]> => {
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", ctx.user._id))
      .order("desc")
      .take(LIST_LIMIT);
    return rows.map(toNotificationView);
  },
});

// Capped so the badge query stays cheap; anything above 99 is shown as "99+".
export const unreadCount = userQuery({
  args: {},
  handler: async (ctx): Promise<number> => {
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) => q.eq("userId", ctx.user._id).eq("readAt", undefined))
      .take(UNREAD_COUNT_CAP);
    return rows.length;
  },
});

export const markRead = userMutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, { notificationId }): Promise<null> => {
    const row = await ctx.db.get(notificationId);
    if (!row || row.userId !== ctx.user._id) {
      throw appError("NOT_FOUND", "We couldn’t find that notification.");
    }
    if (row.readAt === undefined) await ctx.db.patch(notificationId, { readAt: Date.now() });
    return null;
  },
});

export const markAllRead = userMutation({
  args: {},
  handler: async (ctx): Promise<{ marked: number; remaining: boolean }> => {
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) => q.eq("userId", ctx.user._id).eq("readAt", undefined))
      .take(MARK_ALL_BATCH + 1);
    const now = Date.now();
    const batch = unread.slice(0, MARK_ALL_BATCH);
    for (const row of batch) await ctx.db.patch(row._id, { readAt: now });
    return { marked: batch.length, remaining: unread.length > MARK_ALL_BATCH };
  },
});
