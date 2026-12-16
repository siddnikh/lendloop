import type { UserIdentity } from "convex/server";
import type { Doc, Id } from "../_generated/dataModel";
import { env, type QueryCtx } from "../_generated/server";
import { appError } from "./errors";
import type { Role } from "./views";

type LoanParty = "owner" | "borrower";

export function adminEmailSet(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

// Only a verified email may grant admin; the email itself is never stored.
export function roleForIdentity(identity: UserIdentity): Role {
  const email = identity.email?.toLowerCase();
  return identity.emailVerified === true && email && adminEmailSet(env.ADMIN_EMAILS).has(email)
    ? "admin"
    : "user";
}

export async function requireIdentity(ctx: QueryCtx): Promise<UserIdentity> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw appError("UNAUTHENTICATED", "Sign in to continue.");
  return identity;
}

export async function findStoredUser(ctx: QueryCtx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique();
}

// The stored role is only a record of the last sync. Admin is granted only while both the
// stored role and the current token agree, so removing an address from ADMIN_EMAILS (or a
// changed email in Clerk) revokes access on the next call, not at the next ensureCurrent.
export async function findUser(ctx: QueryCtx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const user = await findStoredUser(ctx);
  if (!user) return null;
  const role: Role = user.role === "admin" && roleForIdentity(identity) === "admin" ? "admin" : "user";
  return { ...user, role };
}

export async function requireUser(ctx: QueryCtx): Promise<Doc<"users">> {
  await requireIdentity(ctx);
  const user = await findUser(ctx);
  if (!user) throw appError("UNAUTHENTICATED", "Finish signing in and try again.");
  return user;
}

export async function requireAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw appError("FORBIDDEN", "Only admins can do that.");
  return user;
}

export async function requireToolOwner(
  ctx: QueryCtx,
  user: Doc<"users">,
  toolId: Id<"tools">,
): Promise<Doc<"tools">> {
  const tool = await ctx.db.get(toolId);
  if (!tool || tool.listingStatus !== "active") {
    throw appError("NOT_FOUND", "That tool isn’t listed any more.");
  }
  if (tool.ownerId !== user._id) {
    throw appError("FORBIDDEN", "You can only change your own tools.");
  }
  return tool;
}

const FORBIDDEN_MESSAGES: Record<LoanParty, string> = {
  owner: "Only the person lending this tool can do that.",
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
  if (!loan || !as) throw appError("NOT_FOUND", "We couldn’t find that request.");
  if (!allowed.includes(as)) {
    throw appError("FORBIDDEN", FORBIDDEN_MESSAGES[allowed[0]]);
  }
  return { loan, as };
}
