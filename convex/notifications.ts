import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "./_generated/server";
import { MAX_LOAN_DAYS, addDays, daysBetween, todayUtc } from "./lib/dates";
import { appError } from "./lib/errors";
import { userMutation, userQuery } from "./lib/functions";
import { profilePhotoUrl } from "./lib/profile";
import type { NotificationKind, NotificationPerson, NotificationView } from "./lib/views";

const LIST_LIMIT = 30;
export const UNREAD_COUNT_CAP = 100;
const MARK_ALL_BATCH = 200;

// The other person the notification is about: the other party on a loan, or the lender of a
// tool that is free again. Welcome notifications have none.
async function notificationPerson(ctx: QueryCtx, n: Doc<"notifications">): Promise<NotificationPerson | null> {
  let personId: Id<"users"> | null = null;
  if (n.loanId) {
    const loan = await ctx.db.get(n.loanId);
    if (loan) personId = loan.ownerId === n.userId ? loan.borrowerId : loan.ownerId;
  } else if (n.toolId) {
    personId = (await ctx.db.get(n.toolId))?.ownerId ?? null;
  }
  if (!personId || personId === n.userId) return null;
  const user = await ctx.db.get(personId);
  return user ? { firstName: user.firstName, imageUrl: profilePhotoUrl(user.imageUrl) } : null;
}

async function toNotificationView(ctx: QueryCtx, n: Doc<"notifications">): Promise<NotificationView> {
  return {
    id: n._id,
    kind: n.kind,
    toolId: n.toolId ?? null,
    loanId: n.loanId ?? null,
    title: n.title,
    body: n.body,
    link: n.link,
    createdAt: n.createdAt,
    readAt: n.readAt ?? null,
    person: await notificationPerson(ctx, n),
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
    return Promise.all(rows.map((n) => toNotificationView(ctx, n)));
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

// In-app notifications for loan events. They are written in the same transaction as the
// state change, alongside (never instead of) the outbox row that n8n turns into Discord.

const DEFAULT_NAME = "Neighbour";
const REMINDER_BATCH = 200;

function nameOf(user: Doc<"users"> | null, fallback: string): string {
  const name = user?.firstName.trim();
  return name && name !== DEFAULT_NAME ? name : fallback;
}

type NewNotification = {
  userId: Id<"users">;
  kind: NotificationKind;
  title: string;
  body: string;
  link: string;
  toolId?: Id<"tools">;
  loanId?: Id<"loans">;
  dedupeKey?: string;
  createdAt?: number;
};

// Returns false when a notification with the same dedupeKey already exists.
export async function insertNotification(ctx: MutationCtx, n: NewNotification): Promise<boolean> {
  if (n.dedupeKey !== undefined) {
    const existing = await ctx.db
      .query("notifications")
      .withIndex("by_dedupeKey", (q) => q.eq("dedupeKey", n.dedupeKey))
      .first();
    if (existing) return false;
  }
  await ctx.db.insert("notifications", { ...n, createdAt: n.createdAt ?? Date.now() });
  return true;
}

export const loanLink = (loanId: Id<"loans">) => `/loans/${loanId}`;

export type LoanEvent =
  | { kind: "loan_requested" }
  | { kind: "loan_approved" }
  | { kind: "loan_declined"; reason?: string }
  | { kind: "loan_cancelled"; by: "owner" | "borrower"; wasApproved: boolean }
  | { kind: "loan_returned" };

export type LoanCopy = { title: string; body: string };

export function loanEventCopy(
  event: LoanEvent,
  names: { owner: string; borrower: string; tool: string },
): LoanCopy {
  const { owner, borrower, tool } = names;
  switch (event.kind) {
    case "loan_requested":
      return {
        title: `${borrower} asked to borrow your ${tool}`,
        body: "Say yes or no in Lending. No reason needed if you can’t lend it.",
      };
    case "loan_approved":
      return {
        title: `${owner} said yes to lending you the ${tool}`,
        body: "It’s booked for you. The dates and pickup details are in Borrowing.",
      };
    case "loan_declined":
      return {
        title: `${owner} can’t lend the ${tool} this time`,
        body: event.reason
          ? `${owner} said: “${event.reason}”`
          : "Have a look on Browse. Another neighbour may have one.",
      };
    case "loan_cancelled":
      return event.by === "borrower"
        ? {
            title: `${borrower} cancelled the ${event.wasApproved ? "booking" : "request"} for your ${tool}`,
            body: "Nothing for you to do. Those dates are free again.",
          }
        : {
            title: `${owner} cancelled your booking for the ${tool}`,
            body: "Nothing for you to do. If you still need one, have a look on Browse.",
          };
    case "loan_returned":
      return {
        title: `Loop closed: the ${tool} is back with ${owner}`,
        body: "Thanks for bringing it back. It’s free for the next neighbour now.",
      };
  }
}

function recipientFor(event: LoanEvent): "owner" | "borrower" {
  if (event.kind === "loan_requested") return "owner";
  if (event.kind === "loan_cancelled") return event.by === "owner" ? "borrower" : "owner";
  return "borrower";
}

export async function notifyLoanEvent(
  ctx: MutationCtx,
  loan: Doc<"loans">,
  event: LoanEvent,
  toolName: string,
): Promise<void> {
  const [owner, borrower] = await Promise.all([ctx.db.get(loan.ownerId), ctx.db.get(loan.borrowerId)]);
  const copy = loanEventCopy(event, {
    owner: nameOf(owner, "The lender"),
    borrower: nameOf(borrower, "A neighbour"),
    tool: toolName,
  });
  await insertNotification(ctx, {
    userId: recipientFor(event) === "owner" ? loan.ownerId : loan.borrowerId,
    kind: event.kind,
    toolId: loan.toolId,
    loanId: loan._id,
    link: loanLink(loan._id),
    ...copy,
  });
}

export function welcomeCopy(firstName: string): LoanCopy {
  const name = firstName.trim();
  return {
    title: name && name !== DEFAULT_NAME ? `Welcome to LendLoop, ${name}` : "Welcome to LendLoop",
    body: "Borrow what you need from neighbours and lend what you’re happy to share. Your first steps are on Browse.",
  };
}

export async function sendWelcome(ctx: MutationCtx, user: Doc<"users">): Promise<void> {
  await insertNotification(ctx, { userId: user._id, kind: "welcome", link: "/tools", ...welcomeCopy(user.firstName) });
}

export type ReminderKind = "loan_starts_tomorrow" | "loan_due_tomorrow" | "loan_overdue";

export function reminderCopy(
  kind: ReminderKind,
  names: { owner: string; tool: string },
  daysOverdue = 0,
): LoanCopy {
  const { owner, tool } = names;
  switch (kind) {
    case "loan_starts_tomorrow":
      return {
        title: `Your ${tool} booking starts tomorrow`,
        body: `Pop round to ${owner} to pick it up. The details are in Borrowing.`,
      };
    case "loan_due_tomorrow":
      return {
        title: `The ${tool} is due back tomorrow`,
        body: `It goes back to ${owner} tomorrow. Thanks for looking after it.`,
      };
    case "loan_overdue":
      return {
        title: `The ${tool} was due back ${daysOverdue <= 1 ? "yesterday" : `${daysOverdue} days ago`}`,
        body: `Please drop it back to ${owner} when you can.`,
      };
  }
}

export const reminderDedupeKey = (kind: ReminderKind, loanId: Id<"loans">, day: string) =>
  `${kind}:${loanId}:${day}`;

async function remind(ctx: MutationCtx, loan: Doc<"loans">, kind: ReminderKind, today: string): Promise<boolean> {
  const dedupeKey = reminderDedupeKey(kind, loan._id, today);
  const existing = await ctx.db
    .query("notifications")
    .withIndex("by_dedupeKey", (q) => q.eq("dedupeKey", dedupeKey))
    .first();
  if (existing) return false;
  const [owner, tool] = await Promise.all([ctx.db.get(loan.ownerId), ctx.db.get(loan.toolId)]);
  return insertNotification(ctx, {
    userId: loan.borrowerId,
    kind,
    toolId: loan.toolId,
    loanId: loan._id,
    link: loanLink(loan._id),
    dedupeKey,
    ...reminderCopy(kind, { owner: nameOf(owner, "the lender"), tool: tool?.name ?? "tool" }, daysBetween(loan.endDate, today)),
  });
}

// Daily, from crons.ts. Idempotent per loan, kind and UTC day through dedupeKey, so a re-run or
// a second trigger on the same day sends nothing new. In-app only: Discord reminders for
// overdue loans stay with the n8n workflow.
export const sendLoanReminders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const today = todayUtc();
    const tomorrow = addDays(today, 1);
    const sent = { startsTomorrow: 0, dueTomorrow: 0, overdue: 0 };
    let budget = REMINDER_BATCH;

    // A loan's end is at most MAX_LOAN_DAYS - 1 after its start, which bounds this range.
    const startingSoon = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) =>
        q.eq("status", "approved").gte("endDate", tomorrow).lte("endDate", addDays(tomorrow, MAX_LOAN_DAYS - 1)),
      )
      .collect();
    for (const loan of startingSoon) {
      if (budget <= 0) break;
      if (loan.startDate === tomorrow && (await remind(ctx, loan, "loan_starts_tomorrow", today))) {
        sent.startsTomorrow++;
        budget--;
      } else if (loan.endDate === tomorrow && loan.startDate <= today && (await remind(ctx, loan, "loan_due_tomorrow", today))) {
        sent.dueTomorrow++;
        budget--;
      }
    }

    const overdue = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) => q.eq("status", "approved").lt("endDate", today))
      .take(1000);
    for (const loan of overdue) {
      if (budget <= 0) break;
      if (await remind(ctx, loan, "loan_overdue", today)) {
        sent.overdue++;
        budget--;
      }
    }

    if (budget <= 0) await ctx.scheduler.runAfter(0, internal.notifications.sendLoanReminders, {});
    return sent;
  },
});
