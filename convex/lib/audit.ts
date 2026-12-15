import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export type AuditDetails = Record<string, string | number | boolean | null>;

export async function writeAudit(
  ctx: MutationCtx,
  entry: {
    actorId: Id<"users"> | null;
    action: string;
    targetTable: string;
    targetId: string;
    details?: AuditDetails;
  },
) {
  await ctx.db.insert("auditLog", { ...entry, at: Date.now() });
}
