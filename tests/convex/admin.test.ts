import { afterEach, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { createTool, expectAppError, setupTest, signIn, teardownTest } from "./setup";

afterEach(teardownTest);

async function world() {
  const { t } = setupTest();
  const a = await signIn(t, "Alice");
  const b = await signIn(t, "Bob");
  const c = await signIn(t, "Carol");
  const admin = await signIn(t, "Ada", { email: "admin@example.com" });
  const toolId = await createTool(a.client);
  return { t, a, b, c, admin, toolId };
}

test("plain users get FORBIDDEN on every admin function", async () => {
  const { t, b, toolId } = await world();
  await b.client.mutation(api.loans.request, { toolId, startDate: "2026-12-20", endDate: "2026-12-21" });
  const outboxId = (await t.run((ctx) => ctx.db.query("webhookOutbox").first()))!._id;
  await expectAppError(b.client.mutation(api.admin.removeTool, { toolId }), "FORBIDDEN");
  await expectAppError(
    b.client.query(api.admin.listAllLoans, { paginationOpts: { numItems: 10, cursor: null } }),
    "FORBIDDEN",
  );
  await expectAppError(b.client.query(api.admin.listLenders, {}), "FORBIDDEN");
  await expectAppError(
    b.client.mutation(api.admin.setTrustedLender, { userId: b.id, trusted: true }),
    "FORBIDDEN",
  );
  await expectAppError(b.client.query(api.admin.integrationHealth, {}), "FORBIDDEN");
  await expectAppError(b.client.mutation(api.admin.retryOutbox, { outboxId }), "FORBIDDEN");
  await expectAppError(
    b.client.query(api.admin.auditFor, { targetTable: "tools", targetId: toolId }),
    "FORBIDDEN",
  );
});

test("admin removes a listing mid-loan: started loan stays approved, future booking and pending cancelled", async () => {
  const { t, a, b, c, admin, toolId } = await world();
  const approved = await b.client.mutation(api.loans.request, {
    toolId,
    startDate: "2026-12-15",
    endDate: "2026-12-16",
  });
  await a.client.mutation(api.loans.approve, { loanId: approved });
  const booked = await c.client.mutation(api.loans.request, {
    toolId,
    startDate: "2026-12-20",
    endDate: "2026-12-21",
  });
  await a.client.mutation(api.loans.approve, { loanId: booked });
  const pending = await c.client.mutation(api.loans.request, {
    toolId,
    startDate: "2026-12-25",
    endDate: "2026-12-26",
  });
  await admin.client.mutation(api.admin.removeTool, { toolId, note: "policy" });

  const tool = await t.run((ctx) => ctx.db.get(toolId));
  expect(tool).toMatchObject({ listingStatus: "removed", removalReason: "admin_removed", removalNote: "policy" });
  // The tool is physically with the borrower, so that loan still has to be returned.
  expect((await t.run((ctx) => ctx.db.get(approved)))?.status).toBe("approved");
  for (const id of [booked, pending]) {
    const doc = await t.run((ctx) => ctx.db.get(id));
    expect(doc).toMatchObject({ status: "cancelled", cancelReason: "listing_removed", cancelledBy: admin.id });
  }

  const rows = await t.run((ctx) => ctx.db.query("webhookOutbox").collect());
  const cancelled = rows.filter((r) => r.eventType === "loan.cancelled");
  expect(cancelled.map((r) => r.loanId).sort()).toEqual([booked, pending].sort());
  expect(cancelled.every((r) => r.payload.recipient.role === "borrower")).toBe(true);

  const audit = await admin.client.query(api.admin.auditFor, { targetTable: "tools", targetId: toolId });
  expect(audit.map((r) => r.action)).toContain("tool.admin_remove");
});

test("admin listAllLoans sees others' loans with names and no note", async () => {
  const { b, admin, toolId } = await world();
  await b.client.mutation(api.loans.request, {
    toolId,
    startDate: "2026-12-20",
    endDate: "2026-12-21",
    note: "private note",
  });
  const res = await admin.client.query(api.admin.listAllLoans, {
    paginationOpts: { numItems: 10, cursor: null },
  });
  expect(res.page).toHaveLength(1);
  const row = res.page[0];
  expect(row.owner.firstName).toBe("Alice");
  expect(row.borrower.firstName).toBe("Bob");
  expect("note" in row).toBe(false);
  expect(JSON.stringify(res)).not.toContain("private note");
  const filtered = await admin.client.query(api.admin.listAllLoans, {
    status: "approved",
    paginationOpts: { numItems: 10, cursor: null },
  });
  expect(filtered.page).toHaveLength(0);
});

test("setTrustedLender flips the flag, shows on ToolCard.owner and is audited", async () => {
  const { t, a, b, admin, toolId } = await world();
  await admin.client.mutation(api.admin.setTrustedLender, { userId: a.id, trusted: true });
  expect((await t.run((ctx) => ctx.db.get(a.id)))?.trustedLender).toBe(true);
  const card = await b.client.query(api.tools.get, { toolId });
  expect(card.owner.trustedLender).toBe(true);
  const audit = await admin.client.query(api.admin.auditFor, { targetTable: "users", targetId: a.id });
  expect(audit.find((r) => r.action === "user.set_trusted")?.details).toEqual({ trusted: true });
  await admin.client.mutation(api.admin.setTrustedLender, { userId: a.id, trusted: false });
  expect((await b.client.query(api.tools.get, { toolId })).owner.trustedLender).toBe(false);
});

test("listLenders returns listing and completed-loan counts", async () => {
  const { a, b, admin, toolId } = await world();
  await createTool(a.client, { name: "Rake", category: "garden" });
  const loan = await b.client.mutation(api.loans.request, {
    toolId,
    startDate: "2026-12-15",
    endDate: "2026-12-16",
  });
  await a.client.mutation(api.loans.approve, { loanId: loan });
  await a.client.mutation(api.loans.markReturned, { loanId: loan });
  const lenders = await admin.client.query(api.admin.listLenders, {});
  expect(lenders).toEqual([
    { id: a.id, firstName: "Alice", activeListings: 2, completedLoans: 1, trustedLender: false },
  ]);
});

test("activity.forLoan hides non-public kinds and detail from parties", async () => {
  const { t, a, b, c, admin, toolId } = await world();
  const loan = await b.client.mutation(api.loans.request, {
    toolId,
    startDate: "2026-12-20",
    endDate: "2026-12-21",
  });
  await t.run(async (ctx) => {
    const base = { channel: "n8n" as const, loanId: loan, updatedAt: 1 };
    await ctx.db.insert("automationEvents", {
      ...base,
      idempotencyKey: "k1",
      kind: "workflow_error",
      status: "failed",
      detail: "stack trace",
      occurredAt: 3,
    });
    await ctx.db.insert("automationEvents", {
      ...base,
      idempotencyKey: "k2",
      kind: "notification",
      status: "sent",
      detail: "secret detail",
      occurredAt: 2,
    });
    await ctx.db.insert("automationEvents", {
      ...base,
      idempotencyKey: "k3",
      kind: "reminder",
      status: "sent",
      occurredAt: 1,
    });
  });
  await expectAppError(c.client.query(api.activity.forLoan, { loanId: loan }), "NOT_FOUND");
  for (const who of [a, b, admin]) {
    const items = await who.client.query(api.activity.forLoan, { loanId: loan });
    expect(items.map((i) => i.kind)).toEqual(["notification", "reminder"]);
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(["channel", "kind", "occurredAt", "status"]);
    }
    expect(JSON.stringify(items)).not.toContain("secret detail");
  }
});
