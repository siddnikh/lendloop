/* eslint-disable no-restricted-imports */
import { env, mutation, query } from "./_generated/server";
import { writeAudit } from "./lib/audit";
import { findUser, requireIdentity } from "./lib/auth";
import { cleanSingleLine } from "./lib/sanitize";
import { toMe, type Me, type Role } from "./lib/views";

export function adminEmailSet(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export const ensureCurrent = mutation({
  args: {},
  handler: async (ctx): Promise<Me> => {
    const identity = await requireIdentity(ctx);
    const now = Date.now();
    const firstName = cleanSingleLine(identity.givenName ?? "").slice(0, 40) || "Neighbour";
    // Only a verified email may grant admin; the email itself is never stored.
    const email = identity.email?.toLowerCase();
    const role: Role =
      identity.emailVerified === true && email && adminEmailSet(env.ADMIN_EMAILS).has(email)
        ? "admin"
        : "user";

    const existing = await findUser(ctx);
    if (!existing) {
      const id = await ctx.db.insert("users", {
        tokenIdentifier: identity.tokenIdentifier,
        clerkUserId: identity.subject,
        firstName,
        role,
        trustedLender: false,
        createdAt: now,
        lastSeenAt: now,
      });
      await writeAudit(ctx, {
        actorId: id,
        action: "user.create",
        targetTable: "users",
        targetId: id,
        details: { role },
      });
      return toMe((await ctx.db.get(id))!);
    }

    await ctx.db.patch(existing._id, { firstName, role, lastSeenAt: now });
    if (existing.role !== role) {
      await writeAudit(ctx, {
        actorId: null,
        action: "user.role_sync",
        targetTable: "users",
        targetId: existing._id,
        details: { from: existing.role, to: role },
      });
    }
    return toMe({ ...existing, firstName, role });
  },
});

export const me = query({
  args: {},
  handler: async (ctx): Promise<Me | null> => {
    const user = await findUser(ctx);
    return user ? toMe(user) : null;
  },
});
