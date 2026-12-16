import { afterEach, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { createTool, drainScheduled, expectAppError, setupTest, signIn, teardownTest } from "./setup";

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
  await expectAppError(b.client.query(api.admin.stats, {}), "FORBIDDEN");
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
    {
      id: a.id,
      firstName: "Alice",
      imageUrl: null,
      memberSince: expect.any(Number),
      activeListings: 2,
      completedLoans: 1,
      trustedLender: false,
    },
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

test("overview is admin-only", async () => {
  const { b } = await world();
  await expectAppError(b.client.query(api.admin.overview, {}), "FORBIDDEN");
});

test("overview counts what needs attention: overdue, stale requests, removed-but-out and 24h deliveries", async () => {
  const { t, a, b, c, admin, toolId } = await world();
  const rakeId = await createTool(a.client, { name: "Rake", category: "garden" });
  const overdueLoan = await b.client.mutation(api.loans.request, {
    toolId,
    startDate: "2026-12-15",
    endDate: "2026-12-16",
  });
  await a.client.mutation(api.loans.approve, { loanId: overdueLoan });
  await c.client.mutation(api.loans.request, { toolId: rakeId, startDate: "2026-12-20", endDate: "2026-12-21" });
  await drainScheduled(t);

  vi.setSystemTime(new Date("2026-12-18T10:00:00.000Z"));
  await b.client.mutation(api.loans.request, { toolId: rakeId, startDate: "2026-12-27", endDate: "2026-12-28" });
  await drainScheduled(t);
  const oldest = (await t.run((ctx) => ctx.db.query("webhookOutbox").first()))!;
  await t.run((ctx) => ctx.db.patch(oldest._id, { status: "dead", updatedAt: Date.now() }));
  await admin.client.mutation(api.admin.removeTool, { toolId, note: "Reason: Unsafe" });

  const o = await admin.client.query(api.admin.overview, {});
  expect(o.today).toBe("2026-12-18");
  expect(o.overdue).toMatchObject({ count: 1, more: false });
  expect(o.overdue.preview[0]).toMatchObject({
    id: overdueLoan,
    toolName: "Cordless drill",
    borrower: { firstName: "Bob" },
    owner: { firstName: "Alice" },
    daysOverdue: 2,
  });
  expect(o.onLoanNow.count).toBe(1);
  expect(o.bookedAhead).toBe(0);
  expect(o.pendingRequests.count).toBe(2);
  expect(o.staleRequests.count).toBe(1);
  expect(o.staleRequests.preview[0].borrower.firstName).toBe("Carol");
  expect(o.removedListings).toMatchObject({ count: 1, stillOut: 1 });
  expect(o.removedListings.preview[0]).toMatchObject({
    id: toolId,
    removalReason: "admin_removed",
    loanStillOutId: overdueLoan,
  });
  expect(o.deliveries24h).toEqual({ sent: 1, failed: 1 });
});

test("listAllLoans shows each loan's newest public automation event", async () => {
  const { t, b, c, admin, toolId } = await world();
  const d = await signIn(t, "Dan");
  const quiet = await b.client.mutation(api.loans.request, { toolId, startDate: "2026-12-20", endDate: "2026-12-21" });
  const busy = await c.client.mutation(api.loans.request, { toolId, startDate: "2026-12-24", endDate: "2026-12-25" });
  const internalOnly = await d.client.mutation(api.loans.request, { toolId, startDate: "2026-12-28", endDate: "2026-12-29" });
  const at = Date.now();
  await t.run(async (ctx) => {
    const event = (loanId: typeof busy, key: string, kind: "notification" | "reminder" | "workflow_error", status: "sent" | "failed", occurredAt: number) =>
      ctx.db.insert("automationEvents", { idempotencyKey: key, kind, status, channel: "discord", loanId, occurredAt, updatedAt: occurredAt });
    await event(busy, "a", "notification", "sent", at - 3_600_000);
    await event(busy, "b", "reminder", "failed", at - 60_000);
    await event(busy, "c", "notification", "sent", at - 7_200_000);
    await event(internalOnly, "d", "workflow_error", "failed", at);
  });

  const page = await admin.client.query(api.admin.listAllLoans, { paginationOpts: { numItems: 10, cursor: null } });
  const byId = new Map(page.page.map((l) => [l.id, l.lastActivity]));
  expect(byId.get(busy)).toEqual({ kind: "reminder", status: "failed", channel: "discord", occurredAt: at - 60_000 });
  expect(byId.get(quiet)).toBeNull();
  // Workflow errors are ops detail and stay off loan rows; they show in the notification log.
  expect(byId.get(internalOnly)).toBeNull();
});
