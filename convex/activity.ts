import { v } from "convex/values";
import { appError } from "./lib/errors";
import { userQuery } from "./lib/functions";
import { PUBLIC_ACTIVITY_KINDS, toActivityItem, type ActivityItem } from "./lib/views";

export const forLoan = userQuery({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }): Promise<ActivityItem[]> => {
    const loan = await ctx.db.get(loanId);
    const isParty =
      !!loan && (loan.ownerId === ctx.user._id || loan.borrowerId === ctx.user._id);
    if (!loan || (!isParty && ctx.user.role !== "admin")) {
      throw appError("NOT_FOUND", "We couldn’t find that request.");
    }
    const rows = await ctx.db
      .query("automationEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", loanId))
      .order("desc")
      .take(50);
    return rows
      .filter((r) => PUBLIC_ACTIVITY_KINDS.has(r.kind as ActivityItem["kind"]))
      .slice(0, 20)
      .map(toActivityItem);
  },
});
