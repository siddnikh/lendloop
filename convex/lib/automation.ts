import type { Infer } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type {
  automationKindValidator,
  automationStatusValidator,
  channelValidator,
} from "../schema";
import { redact } from "./sanitize";

export type AutomationEventInput = {
  idempotencyKey: string;
  kind: Infer<typeof automationKindValidator>;
  status: Infer<typeof automationStatusValidator>;
  channel: Infer<typeof channelValidator>;
  loanId?: Id<"loans">;
  eventId?: string;
  n8nExecutionId?: string;
  workflow?: string;
  error?: string;
};

export type RecordResult = "recorded" | "duplicate" | "updated";

// Uniqueness of idempotencyKey holds without a DB constraint because mutations are
// serializable: a racing duplicate conflicts, is retried by Convex, and then sees the row.
export async function upsertAutomationEvent(
  ctx: MutationCtx,
  input: AutomationEventInput,
): Promise<RecordResult> {
  const now = Date.now();
  const existing = await ctx.db
    .query("automationEvents")
    .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", input.idempotencyKey))
    .unique();
  const detail = input.error ? redact(input.error) : undefined;

  if (!existing) {
    await ctx.db.insert("automationEvents", {
      idempotencyKey: input.idempotencyKey,
      kind: input.kind,
      status: input.status,
      channel: input.channel,
      loanId: input.loanId,
      eventId: input.eventId,
      n8nExecutionId: input.n8nExecutionId,
      workflow: input.workflow,
      detail,
      occurredAt: now,
      updatedAt: now,
    });
    return "recorded";
  }
  if (existing.status === "sent") return "duplicate";
  if (input.status === "sent") {
    await ctx.db.patch(existing._id, {
      status: "sent",
      n8nExecutionId: input.n8nExecutionId ?? existing.n8nExecutionId,
      detail: undefined,
      occurredAt: now,
      updatedAt: now,
    });
    return "updated";
  }
  await ctx.db.patch(existing._id, { updatedAt: now });
  return "duplicate";
}
