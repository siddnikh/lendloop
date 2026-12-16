import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  env,
  internalAction,
  internalMutation,
  type MutationCtx,
} from "./_generated/server";
import { upsertAutomationEvent } from "./lib/automation";
import { signRequest } from "./lib/hmac";
import { redact, sanitizeOutbound } from "./lib/sanitize";
import { recordOpsFailure } from "./maintenance";
import type { eventTypeValidator, outboxPayloadValidator } from "./schema";

export type OutboxEventType = Infer<typeof eventTypeValidator>;
export type OutboxPayload = Infer<typeof outboxPayloadValidator>;

export const MAX_ATTEMPTS = 6;
export const BACKOFF_MS = [30_000, 120_000, 600_000, 1_800_000, 7_200_000];
export const DELIVERY_TIMEOUT_MS = 10_000;
export const STUCK_DELIVERING_MS = 5 * 60_000;
const SWEEP_GRACE_MS = 2 * 60_000;
// 404 is missing on purpose: n8n answers 404 while a workflow is being imported or
// re-published, which is a transient state.
const NON_RETRYABLE = new Set([400, 401, 403, 410, 413, 422]);
export const CONFIRM_WITHIN_MS = 15 * 60_000;
export const RECONCILE_LOOKBACK_MS = 6 * 3_600_000;
const RECONCILE_BATCH = 500;

export const notifyKey = (eventId: string) => `notify:${eventId}`;
export const unconfirmedKey = (eventId: string) => `outbox-unconfirmed:${eventId}`;
export const deadKey = (eventId: string) => `outbox-dead:${eventId}`;

export function backoffWithJitter(attempt: number): number {
  const base = BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)];
  return Math.round(base * (0.8 + Math.random() * 0.4));
}

function appBase(): string {
  return env.APP_URL.replace(/\/+$/, "");
}

export function appLink(loanId: Id<"loans">): string {
  return `${appBase()}/loans/${loanId}`;
}

export function toolLink(toolId: Id<"tools">): string {
  return `${appBase()}/tools/${toolId}`;
}

// A tool.available row carries the loan whose return or cancellation freed the tool, because
// the n8n write-back and pre-send check are keyed on a loan id. Its delivery records are kept
// off that loan, so the loan's owner and borrower never see a watcher's notification in
// their activity.
export function activityLoanId(row: Doc<"webhookOutbox">): Id<"loans"> | undefined {
  return row.eventType === "tool.available" ? undefined : row.loanId;
}

async function findEvent(ctx: MutationCtx, idempotencyKey: string) {
  return ctx.db
    .query("automationEvents")
    .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", idempotencyKey))
    .unique();
}

async function markDead(
  ctx: MutationCtx,
  row: Doc<"webhookOutbox">,
  failure: { httpStatus?: number; lastError: string },
) {
  await ctx.db.patch(row._id, {
    status: "dead",
    lastHttpStatus: failure.httpStatus,
    lastError: failure.lastError,
    updatedAt: Date.now(),
  });
  await recordOpsFailure(
    ctx,
    {
      idempotencyKey: deadKey(row.eventId),
      kind: "delivery_failure",
      status: "failed",
      channel: "n8n",
      loanId: activityLoanId(row),
      eventId: row.eventId,
      error: `${row.eventType} undeliverable after ${row.attempts} attempt(s): ${failure.lastError}`,
    },
    `Delivery failed: ${row.eventType} event ${row.eventId} could not be handed to n8n after ${row.attempts} attempt(s). Retry it from Admin > Integration health.`,
  );
  console.warn("outbox.dead", { eventId: row.eventId, attempts: row.attempts, httpStatus: failure.httpStatus });
}

// n8n answering 202 only means it accepted the event; the Discord post happens afterwards.
// A delivered row is confirmed by a "sent" notify:<eventId> write-back. Without one, the
// notification may be lost, so it is recorded as a delivery failure the admin can resend.
export async function flagUnconfirmed(
  ctx: MutationCtx,
  row: Doc<"webhookOutbox">,
  opts: { reason: string; alert: boolean },
) {
  const input = {
    idempotencyKey: unconfirmedKey(row.eventId),
    kind: "delivery_failure" as const,
    status: "failed" as const,
    channel: "discord" as const,
    loanId: activityLoanId(row),
    eventId: row.eventId,
    error: `${row.eventType} ${opts.reason}`,
  };
  if (!opts.alert) return upsertAutomationEvent(ctx, input);
  return recordOpsFailure(
    ctx,
    input,
    `Notification not confirmed: ${row.eventType} event ${row.eventId} ${opts.reason} Resend it from Admin > Integration health.`,
  );
}

export async function enqueue(
  ctx: MutationCtx,
  event: {
    type: OutboxEventType;
    loan: Doc<"loans">;
    toolName: string;
    recipientRole: "owner" | "borrower";
  },
): Promise<Id<"webhookOutbox">> {
  const { loan } = event;
  const recipient = await ctx.db.get(
    event.recipientRole === "owner" ? loan.ownerId : loan.borrowerId,
  );
  const now = Date.now();
  const payload: OutboxPayload = {
    v: 1,
    eventId: crypto.randomUUID(),
    type: event.type,
    occurredAt: new Date(now).toISOString(),
    loanId: loan._id,
    recipient: {
      role: event.recipientRole,
      firstName: sanitizeOutbound(recipient?.firstName ?? "Neighbour", 40),
    },
    tool: { name: sanitizeOutbound(event.toolName, 60) },
    dates: { start: loan.startDate, end: loan.endDate },
    link: appLink(loan._id),
  };
  return insertOutbox(ctx, payload, loan._id);
}

async function insertOutbox(
  ctx: MutationCtx,
  payload: OutboxPayload,
  loanId: Id<"loans">,
): Promise<Id<"webhookOutbox">> {
  const now = Date.now();
  const outboxId = await ctx.db.insert("webhookOutbox", {
    eventId: payload.eventId,
    eventType: payload.type,
    loanId,
    payload,
    status: "pending",
    attempts: 0,
    nextAttemptAt: now,
    createdAt: now,
    updatedAt: now,
  });
  await ctx.scheduler.runAfter(0, internal.outbox.deliver, { outboxId });
  return outboxId;
}

// The v1 payload requires dates; for this event both are the day the tool became free.
export async function enqueueToolAvailable(
  ctx: MutationCtx,
  event: { tool: Doc<"tools">; recipient: Doc<"users">; freedByLoanId: Id<"loans">; day: string },
): Promise<Id<"webhookOutbox">> {
  const now = Date.now();
  const payload: OutboxPayload = {
    v: 1,
    eventId: crypto.randomUUID(),
    type: "tool.available",
    occurredAt: new Date(now).toISOString(),
    loanId: event.freedByLoanId,
    recipient: {
      role: "watcher",
      firstName: sanitizeOutbound(event.recipient.firstName, 40),
    },
    tool: { name: sanitizeOutbound(event.tool.name, 60) },
    dates: { start: event.day, end: event.day },
    link: toolLink(event.tool._id),
  };
  return insertOutbox(ctx, payload, event.freedByLoanId);
}

export const claim = internalMutation({
  args: { outboxId: v.id("webhookOutbox") },
  handler: async (ctx, { outboxId }) => {
    const row = await ctx.db.get(outboxId);
    const now = Date.now();
    // The nextAttemptAt check stops a stale duplicate job from retrying ahead of the backoff.
    if (!row || row.status !== "pending" || row.nextAttemptAt > now + 1_000) return null;
    await ctx.db.patch(outboxId, {
      status: "delivering",
      attempts: row.attempts + 1,
      claimedAt: now,
      updatedAt: now,
    });
    return row.payload;
  },
});

export const markDelivered = internalMutation({
  args: { outboxId: v.id("webhookOutbox"), httpStatus: v.number() },
  handler: async (ctx, { outboxId, httpStatus }) => {
    const row = await ctx.db.get(outboxId);
    if (!row || row.status !== "delivering") return;
    const now = Date.now();
    await ctx.db.patch(outboxId, {
      status: "delivered",
      lastHttpStatus: httpStatus,
      lastError: undefined,
      deliveredAt: now,
      updatedAt: now,
    });
  },
});

export const markFailed = internalMutation({
  args: {
    outboxId: v.id("webhookOutbox"),
    retryable: v.boolean(),
    httpStatus: v.optional(v.number()),
    error: v.string(),
  },
  handler: async (ctx, { outboxId, retryable, httpStatus, error }) => {
    const row = await ctx.db.get(outboxId);
    if (!row || row.status !== "delivering") return;
    const now = Date.now();
    const lastError = redact(error);
    if (retryable && row.attempts < MAX_ATTEMPTS) {
      const delay = backoffWithJitter(row.attempts);
      await ctx.db.patch(outboxId, {
        status: "pending",
        nextAttemptAt: now + delay,
        lastHttpStatus: httpStatus,
        lastError,
        updatedAt: now,
      });
      await ctx.scheduler.runAfter(delay, internal.outbox.deliver, { outboxId });
      return;
    }
    await markDead(ctx, row, { httpStatus, lastError });
  },
});

export const deliver = internalAction({
  args: { outboxId: v.id("webhookOutbox") },
  handler: async (ctx, { outboxId }) => {
    const payload = await ctx.runMutation(internal.outbox.claim, { outboxId });
    if (!payload) return;

    const url = env.N8N_REQUEST_WEBHOOK_URL;
    const secret = env.CONVEX_TO_N8N_HMAC_SECRET;
    if (!url || !secret) {
      await ctx.runMutation(internal.outbox.markFailed, {
        outboxId,
        retryable: false,
        error: "Webhook URL or signing secret is not configured.",
      });
      return;
    }

    const body = JSON.stringify(payload);
    let response: Response;
    try {
      const headers = await signRequest({
        secret,
        method: "POST",
        path: new URL(url).pathname,
        body,
      });
      response = await fetch(url, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body,
        // A redirect would re-send the signed body to another host.
        redirect: "error",
        signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
      });
    } catch (err) {
      await ctx.runMutation(internal.outbox.markFailed, {
        outboxId,
        retryable: true,
        error: err instanceof Error ? `${err.name}: ${err.message}` : "Network error",
      });
      return;
    }

    if (response.ok) {
      await ctx.runMutation(internal.outbox.markDelivered, {
        outboxId,
        httpStatus: response.status,
      });
      return;
    }
    await ctx.runMutation(internal.outbox.markFailed, {
      outboxId,
      retryable: !NON_RETRYABLE.has(response.status),
      httpStatus: response.status,
      error: `HTTP ${response.status}`,
    });
  },
});

export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let rescheduled = 0;
    let deadLettered = 0;
    let unconfirmed = 0;
    const stuck = await ctx.db
      .query("webhookOutbox")
      .withIndex("by_status_next", (q) => q.eq("status", "delivering"))
      .take(100);
    for (const row of stuck) {
      if ((row.claimedAt ?? row.updatedAt) > now - STUCK_DELIVERING_MS) continue;
      if (row.attempts >= MAX_ATTEMPTS) {
        await markDead(ctx, row, {
          httpStatus: row.lastHttpStatus,
          lastError: `Stuck in delivering after ${row.attempts} attempt(s).`,
        });
        deadLettered++;
        continue;
      }
      await ctx.db.patch(row._id, { status: "pending", nextAttemptAt: now, updatedAt: now });
      await ctx.scheduler.runAfter(0, internal.outbox.deliver, { outboxId: row._id });
      rescheduled++;
    }
    const overdue = await ctx.db
      .query("webhookOutbox")
      .withIndex("by_status_next", (q) =>
        q.eq("status", "pending").lt("nextAttemptAt", now - SWEEP_GRACE_MS),
      )
      .take(100);
    for (const row of overdue) {
      await ctx.db.patch(row._id, { nextAttemptAt: now, updatedAt: now });
      await ctx.scheduler.runAfter(0, internal.outbox.deliver, { outboxId: row._id });
      rescheduled++;
    }
    // nextAttemptAt is at or before deliveredAt, so this window bounds the scan to recent rows.
    const delivered = await ctx.db
      .query("webhookOutbox")
      .withIndex("by_status_next", (q) =>
        q
          .eq("status", "delivered")
          .gt("nextAttemptAt", now - RECONCILE_LOOKBACK_MS)
          .lt("nextAttemptAt", now - CONFIRM_WITHIN_MS),
      )
      .take(RECONCILE_BATCH);
    for (const row of delivered) {
      if ((row.deliveredAt ?? row.updatedAt) > now - CONFIRM_WITHIN_MS) continue;
      if ((await findEvent(ctx, notifyKey(row.eventId)))?.status === "sent") continue;
      if (await findEvent(ctx, unconfirmedKey(row.eventId))) continue;
      await flagUnconfirmed(ctx, row, {
        reason: "was accepted by n8n but Discord delivery was not confirmed within 15 minutes.",
        alert: true,
      });
      unconfirmed++;
    }
    return { rescheduled, deadLettered, unconfirmed };
  },
});
