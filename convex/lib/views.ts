import type { Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type {
  categoryValidator,
  conditionValidator,
  loanStatusValidator,
} from "../schema";
import { blocksApproval, heldRange, todayUtc } from "./dates";

export type Category = Infer<typeof categoryValidator>;
export type Condition = Infer<typeof conditionValidator>;
export type LoanStatus = Infer<typeof loanStatusValidator>;
export type Role = "admin" | "user";
export type Availability = "available" | "on_loan" | "booked";

export type Me = {
  id: Id<"users">;
  firstName: string;
  role: Role;
  trustedLender: boolean;
};

export type PublicPerson = { firstName: string; trustedLender: boolean };

export type DateRange = { startDate: string; endDate: string };

export type ToolCard = {
  id: Id<"tools">;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  availability: Availability;
  owner: PublicPerson;
  isMine: boolean;
};

export type MyToolCard = ToolCard & { pendingRequestCount: number };

export type ActivityItem = {
  kind: "notification" | "reminder" | "delivery_failure";
  status: "sent" | "failed";
  channel: "discord" | "n8n" | "convex";
  occurredAt: number;
};

export type LoanView = {
  id: Id<"loans">;
  status: LoanStatus;
  startDate: string;
  endDate: string;
  isOverdue: boolean;
  myRole: "owner" | "borrower" | "admin";
  tool: { id: Id<"tools">; name: string; category: Category; removed: boolean };
  counterpart: PublicPerson;
  requestedAt: number;
  decidedAt?: number;
  returnedAt?: number;
  cancelledAt?: number;
  cancelReason?: NonNullable<Doc<"loans">["cancelReason"]>;
  declineReason?: string;
  note?: string;
  conflict?: boolean;
  lastActivity: ActivityItem | null;
};

export type AdminLoanView = LoanView & { owner: PublicPerson; borrower: PublicPerson };

export type ToolDetail = ToolCard & {
  removed: boolean;
  bookedRanges: DateRange[];
  myOpenRequest: LoanView | null;
};

export const PUBLIC_ACTIVITY_KINDS = new Set<ActivityItem["kind"]>([
  "notification",
  "reminder",
  "delivery_failure",
]);

export function toMe(user: Doc<"users">): Me {
  return {
    id: user._id,
    firstName: user.firstName,
    role: user.role,
    trustedLender: user.trustedLender,
  };
}

export function toPublicPerson(user: Doc<"users"> | null): PublicPerson {
  return user
    ? { firstName: user.firstName, trustedLender: user.trustedLender }
    : { firstName: "Former neighbour", trustedLender: false };
}

// Convex re-runs a query when what it read changes, not when the clock does. Reading the clock
// document, which a cron touches at UTC midnight, makes every date-dependent query re-run then.
// The value still comes from the real clock so a late cron can't serve a wrong date.
export async function currentDay(ctx: QueryCtx): Promise<string> {
  await ctx.db
    .query("clock")
    .withIndex("by_key", (q) => q.eq("key", "day"))
    .unique();
  return todayUtc();
}

export function isLoanOverdue(loan: Doc<"loans">, today: string): boolean {
  return loan.status === "approved" && loan.endDate < today;
}

export async function upcomingApprovedRanges(
  ctx: QueryCtx,
  toolId: Id<"tools">,
  today: string,
): Promise<DateRange[]> {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
  // Every approved loan matters: future ones block dates, past-due ones keep the tool out
  // through today.
  return approved
    .map((l) => heldRange(l, today))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function availabilityFrom(ranges: DateRange[], today: string): Availability {
  // An approved loan that is past its end date but not returned still means the tool is out.
  if (ranges.some((r) => r.startDate <= today)) return "on_loan";
  if (ranges.some((r) => r.startDate > today)) return "booked";
  return "available";
}

export async function toToolCard(
  ctx: QueryCtx,
  tool: Doc<"tools">,
  viewerId: Id<"users">,
  today: string,
): Promise<ToolCard> {
  const owner = await ctx.db.get(tool.ownerId);
  const ranges = await upcomingApprovedRanges(ctx, tool._id, today);
  return {
    id: tool._id,
    name: tool.name,
    category: tool.category,
    condition: tool.condition,
    description: tool.description,
    availability: availabilityFrom(ranges, today),
    owner: toPublicPerson(owner),
    isMine: tool.ownerId === viewerId,
  };
}

export async function latestActivity(
  ctx: QueryCtx,
  loanId: Id<"loans">,
): Promise<ActivityItem | null> {
  const rows = await ctx.db
    .query("automationEvents")
    .withIndex("by_loan", (q) => q.eq("loanId", loanId))
    .order("desc")
    .take(20);
  const row = rows.find((r) => PUBLIC_ACTIVITY_KINDS.has(r.kind as ActivityItem["kind"]));
  return row ? toActivityItem(row) : null;
}

export function toActivityItem(row: Doc<"automationEvents">): ActivityItem {
  return {
    kind: row.kind as ActivityItem["kind"],
    status: row.status,
    channel: row.channel,
    occurredAt: row.occurredAt,
  };
}

export async function hasApprovedOverlap(
  ctx: QueryCtx,
  loan: Doc<"loans">,
  today: string,
): Promise<boolean> {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId).eq("status", "approved"))
    .collect();
  return approved.some((a) => a._id !== loan._id && blocksApproval(a, loan, today));
}

export async function toLoanView(
  ctx: QueryCtx,
  loan: Doc<"loans">,
  viewerId: Id<"users">,
  opts: { today: string; asAdmin?: boolean },
): Promise<LoanView> {
  const tool = await ctx.db.get(loan.toolId);
  const myRole =
    loan.ownerId === viewerId ? "owner" : loan.borrowerId === viewerId ? "borrower" : "admin";
  const counterpartId = myRole === "owner" ? loan.borrowerId : loan.ownerId;
  const counterpart = await ctx.db.get(counterpartId);
  const view: LoanView = {
    id: loan._id,
    status: loan.status,
    startDate: loan.startDate,
    endDate: loan.endDate,
    isOverdue: isLoanOverdue(loan, opts.today),
    myRole: opts.asAdmin && myRole === "admin" ? "admin" : myRole,
    tool: {
      id: loan.toolId,
      name: tool?.name ?? "Removed tool",
      category: tool?.category ?? "other",
      removed: !tool || tool.listingStatus === "removed",
    },
    counterpart: toPublicPerson(counterpart),
    requestedAt: loan.requestedAt,
    lastActivity: await latestActivity(ctx, loan._id),
  };
  if (loan.decidedAt !== undefined) view.decidedAt = loan.decidedAt;
  if (loan.returnedAt !== undefined) view.returnedAt = loan.returnedAt;
  if (loan.cancelledAt !== undefined) view.cancelledAt = loan.cancelledAt;
  if (loan.cancelReason !== undefined) view.cancelReason = loan.cancelReason;
  // The note and the decline reason are between the two parties; admins don't see them.
  if (myRole !== "admin") {
    if (loan.declineReason !== undefined) view.declineReason = loan.declineReason;
    if (loan.note !== undefined) view.note = loan.note;
  }
  if (myRole === "owner" && loan.status === "requested") {
    view.conflict = await hasApprovedOverlap(ctx, loan, opts.today);
  }
  return view;
}
