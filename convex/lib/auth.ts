import type { UserIdentity } from "convex/server";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { appError } from "./errors";

type LoanParty = "owner" | "borrower";

export async function requireIdentity(ctx: QueryCtx): Promise<UserIdentity> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw appError("UNAUTHENTICATED", "Sign in to continue.");
  return identity;
}

export async function findUser(ctx: QueryCtx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique();
}

export async function requireUser(ctx: QueryCtx): Promise<Doc<"users">> {
  await requireIdentity(ctx);
  const user = await findUser(ctx);
  if (!user) throw appError("UNAUTHENTICATED", "Finish signing in and try again.");
  return user;
}

export async function requireAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw appError("FORBIDDEN", "Admins only.");
  return user;
}

export async function requireToolOwner(
  ctx: QueryCtx,
  user: Doc<"users">,
  toolId: Id<"tools">,
): Promise<Doc<"tools">> {
  const tool = await ctx.db.get(toolId);
  if (!tool || tool.listingStatus !== "active") {
    throw appError("NOT_FOUND", "That listing no longer exists.");
  }
  if (tool.ownerId !== user._id) {
    throw appError("FORBIDDEN", "You can only change your own listings.");
  }
  return tool;
}

const FORBIDDEN_MESSAGES: Record<LoanParty, string> = {
  owner: "Only the tool's owner can do that.",
  borrower: "Only the borrower can do that.",
};

export async function requireLoanParty(
  ctx: QueryCtx,
  user: Doc<"users">,
  loanId: Id<"loans">,
  allowed: LoanParty[],
): Promise<{ loan: Doc<"loans">; as: LoanParty }> {
  const loan = await ctx.db.get(loanId);
  const as: LoanParty | null = !loan
    ? null
    : loan.ownerId === user._id
      ? "owner"
      : loan.borrowerId === user._id
        ? "borrower"
        : null;
  // Non-parties get NOT_FOUND, never FORBIDDEN, so loan ids can't be probed for existence.
  if (!loan || !as) throw appError("NOT_FOUND", "That request doesn't exist.");
  if (!allowed.includes(as)) {
    throw appError("FORBIDDEN", FORBIDDEN_MESSAGES[allowed[0]]);
  }
  return { loan, as };
}
