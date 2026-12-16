import { v } from "convex/values";
// eslint-disable-next-line no-restricted-imports -- these run before a users row exists.
import { mutation, query } from "./_generated/server";
import { writeAudit } from "./lib/audit";
import { findStoredUser, findUser, requireIdentity, roleForIdentity } from "./lib/auth";
import { userMutation, userQuery } from "./lib/functions";
import { profilePhotoUrl } from "./lib/profile";
import { cleanSingleLine, requireLength } from "./lib/sanitize";
import { toMe, type Me } from "./lib/views";
import { sendWelcome } from "./notifications";

export const DEFAULT_FIRST_NAME = "Neighbour";

export const ensureCurrent = mutation({
  args: {},
  handler: async (ctx): Promise<Me> => {
    const identity = await requireIdentity(ctx);
    const now = Date.now();
    const givenName = cleanSingleLine(identity.givenName ?? "").slice(0, 40);
    const role = roleForIdentity(identity);
    const photo = profilePhotoUrl(identity.pictureUrl);

    const existing = await findStoredUser(ctx);
    if (!existing) {
      const id = await ctx.db.insert("users", {
        tokenIdentifier: identity.tokenIdentifier,
        clerkUserId: identity.subject,
        firstName: givenName || DEFAULT_FIRST_NAME,
        role,
        trustedLender: false,
        createdAt: now,
        lastSeenAt: now,
        welcomedAt: now,
        ...(photo && { imageUrl: photo }),
      });
      await sendWelcome(ctx, (await ctx.db.get(id))!);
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
    // Same for the photo: a token from before the `picture` claim existed keeps the stored one.
    // A claim that is present but points at Clerk's generated avatar means the photo was removed.
    const imageUrl = identity.pictureUrl === undefined ? existing.imageUrl : (photo ?? undefined);
    const welcomeNow = existing.welcomePending === true;
    await ctx.db.patch(existing._id, {
      firstName,
      role,
      lastSeenAt: now,
      ...(imageUrl !== existing.imageUrl && { imageUrl }),
      ...(welcomeNow && { welcomePending: undefined, welcomedAt: now }),
    });
    if (welcomeNow) await sendWelcome(ctx, { ...existing, firstName });
    if (existing.role !== role) {
      await writeAudit(ctx, {
        actorId: null,
        action: "user.role_sync",
        targetTable: "users",
        targetId: existing._id,
        details: { from: existing.role, to: role },
      });
    }
    return toMe({ ...existing, firstName, role, imageUrl });
  },
});

export const me = query({
  args: {},
  handler: async (ctx): Promise<Me | null> => {
    const user = await findUser(ctx);
    return user ? toMe(user) : null;
  },
});

export type OnboardingStepKey = "name" | "list" | "borrow" | "watch" | "tour";

export type OnboardingStatus = {
  steps: { key: OnboardingStepKey; done: boolean }[];
  doneCount: number;
  total: number;
  complete: boolean;
  checklistDismissed: boolean;
  tourCompleted: boolean;
  // Only accounts that went through the welcome get the tour started for them; accounts from
  // before onboarding existed can still take it from the account menu.
  autoStartTour: boolean;
};

// Progress comes from real rows, so a step done anywhere in the app ticks off here too.
export const onboarding = userQuery({
  args: {},
  handler: async (ctx): Promise<OnboardingStatus> => {
    const user = ctx.user;
    const [tool, loan, watch] = await Promise.all([
      ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", user._id)).first(),
      ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", user._id)).first(),
      ctx.db.query("toolWatches").withIndex("by_user_notified", (q) => q.eq("userId", user._id)).first(),
    ]);
    const steps: OnboardingStatus["steps"] = [
      ...(user.firstName === DEFAULT_FIRST_NAME ? [{ key: "name" as const, done: false }] : []),
      { key: "list", done: tool !== null },
      { key: "borrow", done: loan !== null },
      { key: "watch", done: watch !== null },
      { key: "tour", done: user.tourCompletedAt !== undefined },
    ];
    const doneCount = steps.filter((s) => s.done).length;
    return {
      steps,
      doneCount,
      total: steps.length,
      complete: doneCount === steps.length,
      checklistDismissed: user.checklistDismissedAt !== undefined,
      tourCompleted: user.tourCompletedAt !== undefined,
      autoStartTour:
        user.welcomedAt !== undefined && user.tourCompletedAt === undefined && user.tourSkippedAt === undefined,
    };
  },
});

export const setFirstName = userMutation({
  args: { firstName: v.string() },
  handler: async (ctx, { firstName }): Promise<null> => {
    const name = requireLength(cleanSingleLine(firstName), "First name", 1, 40);
    await ctx.db.patch(ctx.user._id, { firstName: name });
    return null;
  },
});

export const setChecklistDismissed = userMutation({
  args: { dismissed: v.boolean() },
  handler: async (ctx, { dismissed }): Promise<null> => {
    await ctx.db.patch(ctx.user._id, { checklistDismissedAt: dismissed ? Date.now() : undefined });
    return null;
  },
});

export const finishTour = userMutation({
  args: { outcome: v.union(v.literal("completed"), v.literal("skipped")) },
  handler: async (ctx, { outcome }): Promise<null> => {
    const now = Date.now();
    await ctx.db.patch(
      ctx.user._id,
      outcome === "completed" ? { tourCompletedAt: now } : { tourSkippedAt: ctx.user.tourSkippedAt ?? now },
    );
    return null;
  },
});
