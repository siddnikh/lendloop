import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const categoryValidator = v.union(
  v.literal("power_tools"),
  v.literal("hand_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("cleaning"),
  v.literal("appliances"),
  v.literal("events"),
  v.literal("sports"),
  v.literal("other"),
);

export const conditionValidator = v.union(
  v.literal("like_new"),
  v.literal("good"),
  v.literal("fair"),
  v.literal("worn"),
);

export const loanStatusValidator = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export const roleValidator = v.union(v.literal("admin"), v.literal("user"));

export const eventTypeValidator = v.union(
  v.literal("loan.requested"),
  v.literal("loan.approved"),
  v.literal("loan.declined"),
  v.literal("loan.cancelled"),
  v.literal("loan.returned"),
  v.literal("tool.available"),
);

export const automationKindValidator = v.union(
  v.literal("notification"),
  v.literal("reminder"),
  v.literal("workflow_error"),
  v.literal("delivery_failure"),
  v.literal("missed_run"),
);

export const automationStatusValidator = v.union(
  v.literal("sent"),
  v.literal("failed"),
);

export const channelValidator = v.union(
  v.literal("discord"),
  v.literal("n8n"),
  v.literal("convex"),
);

export const outboxPayloadValidator = v.object({
  v: v.literal(1),
  eventId: v.string(),
  type: eventTypeValidator,
  occurredAt: v.string(),
  loanId: v.string(),
  recipient: v.object({
    role: v.union(v.literal("owner"), v.literal("borrower"), v.literal("watcher")),
    firstName: v.string(),
  }),
  // No longer sent. Optional only so outbox rows written before the change still validate;
  // retention deletes the last of them within 90 days, and then both fields can go.
  tool: v.optional(v.object({ name: v.string() })),
  dates: v.optional(v.object({ start: v.string(), end: v.string() })),
  link: v.string(),
});

export const notificationKindValidator = v.union(
  v.literal("tool_available"),
  v.literal("welcome"),
  v.literal("loan_requested"),
  v.literal("loan_approved"),
  v.literal("loan_declined"),
  v.literal("loan_cancelled"),
  v.literal("loan_starts_tomorrow"),
  v.literal("loan_due_tomorrow"),
  v.literal("loan_overdue"),
  v.literal("loan_returned"),
);

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    clerkUserId: v.string(),
    firstName: v.string(),
    role: roleValidator,
    trustedLender: v.boolean(),
    trustedLenderSetBy: v.optional(v.id("users")),
    trustedLenderSetAt: v.optional(v.number()),
    createdAt: v.number(),
    lastSeenAt: v.number(),
    // Onboarding. Rows from before onboarding existed have none of these, so existing
    // accounts never get a welcome or an automatic tour. `welcomePending` marks a row the
    // seed created (or reset) for someone who hasn't signed in yet.
    welcomePending: v.optional(v.boolean()),
    welcomedAt: v.optional(v.number()),
    tourCompletedAt: v.optional(v.number()),
    tourSkippedAt: v.optional(v.number()),
    checklistDismissedAt: v.optional(v.number()),
    // An uploaded Clerk photo only (never Clerk's generated avatar); shown to signed-in
    // neighbours wherever the first name is.
    imageUrl: v.optional(v.string()),
    // Overrides _creationTime for "Member since"; only the demo seed sets it.
    memberSince: v.optional(v.number()),
  })
    .index("by_tokenIdentifier", ["tokenIdentifier"])
    .index("by_role", ["role"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    listingStatus: v.union(v.literal("active"), v.literal("removed")),
    removedAt: v.optional(v.number()),
    removedBy: v.optional(v.id("users")),
    removalReason: v.optional(
      v.union(v.literal("owner_deleted"), v.literal("admin_removed")),
    ),
    removalNote: v.optional(v.string()),
    photoStorageId: v.optional(v.id("_storage")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId", "listingStatus"])
    .index("by_status_category", ["listingStatus", "category"])
    .index("by_photo", ["photoStorageId"]),

  // One row per upload URL handed out, so a user can't mint unlimited upload URLs.
  photoUploadGrants: defineTable({
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_user", ["userId", "createdAt"])
    .index("by_createdAt", ["createdAt"]),

  toolWatches: defineTable({
    toolId: v.id("tools"),
    userId: v.id("users"),
    createdAt: v.number(),
    notifiedAt: v.optional(v.number()),
  })
    .index("by_user_tool", ["userId", "toolId"])
    .index("by_tool_notified", ["toolId", "notifiedAt"])
    .index("by_user_notified", ["userId", "notifiedAt"]),

  notifications: defineTable({
    userId: v.id("users"),
    kind: notificationKindValidator,
    toolId: v.optional(v.id("tools")),
    loanId: v.optional(v.id("loans")),
    // Set on notifications that must exist at most once, e.g. one reminder per loan per day.
    dedupeKey: v.optional(v.string()),
    title: v.string(),
    body: v.string(),
    link: v.string(),
    createdAt: v.number(),
    readAt: v.optional(v.number()),
  })
    .index("by_user", ["userId", "createdAt"])
    .index("by_user_read", ["userId", "readAt"])
    .index("by_dedupeKey", ["dedupeKey"])
    .index("by_loan", ["loanId"])
    .index("by_tool", ["toolId"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
    status: loanStatusValidator,
    requestedAt: v.number(),
    decidedAt: v.optional(v.number()),
    decidedBy: v.optional(v.id("users")),
    declineReason: v.optional(v.string()),
    cancelledAt: v.optional(v.number()),
    cancelledBy: v.optional(v.id("users")),
    cancelReason: v.optional(
      v.union(
        v.literal("borrower"),
        v.literal("owner"),
        v.literal("listing_removed"),
        v.literal("expired"),
      ),
    ),
    returnedAt: v.optional(v.number()),
    returnedBy: v.optional(v.id("users")),
  })
    .index("by_borrower", ["borrowerId", "status"])
    .index("by_owner", ["ownerId", "status"])
    .index("by_tool", ["toolId", "status"])
    .index("by_status_endDate", ["status", "endDate"]),

  automationEvents: defineTable({
    idempotencyKey: v.string(),
    kind: automationKindValidator,
    status: automationStatusValidator,
    channel: channelValidator,
    loanId: v.optional(v.id("loans")),
    eventId: v.optional(v.string()),
    n8nExecutionId: v.optional(v.string()),
    workflow: v.optional(v.string()),
    detail: v.optional(v.string()),
    occurredAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_idempotencyKey", ["idempotencyKey"])
    .index("by_loan", ["loanId", "occurredAt"])
    .index("by_kind_status", ["kind", "status", "occurredAt"]),

  webhookOutbox: defineTable({
    eventId: v.string(),
    eventType: eventTypeValidator,
    loanId: v.id("loans"),
    payload: outboxPayloadValidator,
    status: v.union(
      v.literal("pending"),
      v.literal("delivering"),
      v.literal("delivered"),
      v.literal("dead"),
    ),
    attempts: v.number(),
    nextAttemptAt: v.number(),
    claimedAt: v.optional(v.number()),
    lastHttpStatus: v.optional(v.number()),
    lastError: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    deliveredAt: v.optional(v.number()),
  })
    .index("by_eventId", ["eventId"])
    .index("by_status_next", ["status", "nextAttemptAt"]),

  auditLog: defineTable({
    actorId: v.union(v.id("users"), v.null()),
    action: v.string(),
    targetTable: v.string(),
    targetId: v.string(),
    details: v.optional(
      v.record(v.string(), v.union(v.string(), v.number(), v.boolean(), v.null())),
    ),
    at: v.number(),
  })
    .index("by_target", ["targetTable", "targetId", "at"])
    .index("by_actor", ["actorId", "at"]),

  // Touched once a day so queries that depend on the date re-run at UTC midnight.
  clock: defineTable({
    key: v.literal("day"),
    day: v.string(),
    tickedAt: v.number(),
  }).index("by_key", ["key"]),

  // One row per row the demo seed inserted. The seed skips any key already here, even if
  // reviewers have since changed or deleted the row, so a re-run never duplicates or resets.
  seedRecords: defineTable({
    key: v.string(),
    targetTable: v.string(),
    targetId: v.string(),
    createdAt: v.number(),
  }).index("by_key", ["key"]),

  integrationState: defineTable({
    key: v.literal("singleton"),
    lastOverdueFetchAt: v.optional(v.number()),
  }).index("by_key", ["key"]),
});
