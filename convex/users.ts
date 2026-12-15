// eslint-disable-next-line no-restricted-imports -- these run before a users row exists.
import { mutation, query } from "./_generated/server";
import { writeAudit } from "./lib/audit";
import { findStoredUser, findUser, requireIdentity, roleForIdentity } from "./lib/auth";
import { cleanSingleLine } from "./lib/sanitize";
import { toMe, type Me } from "./lib/views";

export const ensureCurrent = mutation({
  args: {},
  handler: async (ctx): Promise<Me> => {
    const identity = await requireIdentity(ctx);
    const now = Date.now();
    const givenName = cleanSingleLine(identity.givenName ?? "").slice(0, 40);
    const role = roleForIdentity(identity);

    const existing = await findStoredUser(ctx);
    if (!existing) {
      const id = await ctx.db.insert("users", {
        tokenIdentifier: identity.tokenIdentifier,
        clerkUserId: identity.subject,
        firstName: givenName || "Neighbour",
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

    // A token without a given name must not wipe the name we already have.
    const firstName = givenName || existing.firstName;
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
