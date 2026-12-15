import { z } from "zod";

const shortId = z.string().min(1).max(128);
const errorText = z.string().max(2000).optional();

export const reminderStatusBody = z
  .object({
    v: z.literal(1),
    reminderKey: z.string().regex(/^[^:\s]{1,64}:\d{4}-\d{2}-\d{2}$/),
    loanId: shortId,
    status: z.enum(["sent", "failed"]),
    channel: z.literal("discord"),
    n8nExecutionId: shortId,
    error: errorText,
  })
  .strict();

export const automationEventBody = z
  .object({
    v: z.literal(1),
    idempotencyKey: z.string().min(1).max(200),
    kind: z.enum(["notification", "workflow_error"]),
    status: z.enum(["sent", "failed"]),
    eventId: shortId.optional(),
    loanId: shortId.optional(),
    channel: z.enum(["discord", "n8n"]),
    workflow: z.string().max(120).optional(),
    n8nExecutionId: shortId,
    error: errorText,
  })
  .strict()
  .superRefine((body, ctx) => {
    // n8n may only write the key shape its kind implies, so it can't overwrite reminder or
    // outbox records by choosing a key.
    const expected =
      body.kind === "notification"
        ? body.eventId && `notify:${body.eventId}`
        : `n8n-error:${body.n8nExecutionId}`;
    if (!expected || body.idempotencyKey !== expected) {
      ctx.addIssue({ code: "custom", message: "idempotencyKey does not match kind" });
    }
  });

export const notificationCheckBody = z
  .object({ v: z.literal(1), eventId: shortId, loanId: shortId })
  .strict();

export type ReminderStatusBody = z.infer<typeof reminderStatusBody>;
export type AutomationEventBody = z.infer<typeof automationEventBody>;

export type OverdueLoansResponse = {
  v: 1;
  reminderDate: string;
  loans: {
    loanId: string;
    reminderKey: string;
    borrowerFirstName: string;
    toolName: string;
    endDate: string;
    daysOverdue: number;
    link: string;
  }[];
};
