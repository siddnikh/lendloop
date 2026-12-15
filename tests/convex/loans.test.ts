import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { TODAY, createTool, expectAppError, setupTest, signIn, teardownTest, type T } from "./setup";

afterEach(teardownTest);

type Client = Awaited<ReturnType<typeof signIn>>["client"];

function request(client: Client, toolId: Id<"tools">, startDate: string, endDate: string, note?: string) {
  return client.mutation(api.loans.request, { toolId, startDate, endDate, note });
}

async function world(toolName?: string) {
  const { t } = setupTest();
  const a = await signIn(t, "Alice");
  const b = await signIn(t, "Bob");
  const c = await signIn(t, "Carol");
  const admin = await signIn(t, "Ada", { email: "admin@example.com" });
  const toolId = await createTool(a.client, toolName ? { name: toolName } : {});
  return { t, a, b, c, admin, toolId };
}

const outbox = (t: T) => t.run((ctx) => ctx.db.query("webhookOutbox").collect());

describe("authorization", () => {
  test("non-party gets NOT_FOUND everywhere", async () => {
    const { t, a, b, c, toolId } = await world();
    const loan = await request(b.client, toolId, "2026-12-20", "2026-12-21");
    await expectAppError(c.client.mutation(api.loans.approve, { loanId: loan }), "NOT_FOUND");
    await expectAppError(c.client.mutation(api.loans.decline, { loanId: loan }), "NOT_FOUND");
    await expectAppError(c.client.mutation(api.loans.markReturned, { loanId: loan }), "NOT_FOUND");
    await expectAppError(c.client.mutation(api.loans.cancel, { loanId: loan }), "NOT_FOUND");
    await expectAppError(c.client.query(api.loans.get, { loanId: loan }), "NOT_FOUND");
    expect((await t.run((ctx) => ctx.db.get(loan)))?.status).toBe("requested");
    expect(a.id).toBeDefined();
  });

  test("borrower cannot approve, decline or mark returned", async () => {
    const { b, toolId } = await world();
    const loan = await request(b.client, toolId, "2026-12-20", "2026-12-21");
    await expectAppError(b.client.mutation(api.loans.approve, { loanId: loan }), "FORBIDDEN");
    await expectAppError(b.client.mutation(api.loans.decline, { loanId: loan }), "FORBIDDEN");
    await expectAppError(b.client.mutation(api.loans.markReturned, { loanId: loan }), "FORBIDDEN");
  });

  test("owner cannot cancel", async () => {
    const { a, b, toolId } = await world();
    const loan = await request(b.client, toolId, "2026-12-20", "2026-12-21");
    await expectAppError(a.client.mutation(api.loans.cancel, { loanId: loan }), "FORBIDDEN");
  });

  test("owner cannot request their own tool", async () => {
    const { a, toolId } = await world();
    await expectAppError(request(a.client, toolId, "2026-12-20", "2026-12-21"), "FORBIDDEN");
  });

  test("admin who is not a party cannot act on a loan but can read it without the note", async () => {
    const { b, a, admin, toolId } = await world();
    const loan = await request(b.client, toolId, "2026-12-20", "2026-12-21", "secret note");
    await expectAppError(admin.client.mutation(api.loans.approve, { loanId: loan }), "NOT_FOUND");
    await expectAppError(admin.client.mutation(api.loans.decline, { loanId: loan }), "NOT_FOUND");
    await expectAppError(admin.client.mutation(api.loans.markReturned, { loanId: loan }), "NOT_FOUND");
    await expectAppError(admin.client.mutation(api.loans.cancel, { loanId: loan }), "NOT_FOUND");
    const view = await admin.client.query(api.loans.get, { loanId: loan });
    expect(view.myRole).toBe("admin");
    expect("note" in view).toBe(false);
    expect(JSON.stringify(view)).not.toContain("secret note");
    expect((await a.client.query(api.loans.get, { loanId: loan })).note).toBe("secret note");
    expect((await b.client.query(api.loans.get, { loanId: loan })).note).toBe("secret note");
  });
});

describe("date validation", () => {
  test.each([
    ["bad format", "2026-1-5", "2026-12-20"],
    ["impossible date", "2027-02-30", "2027-03-01"],
    ["start in the past", "2026-12-14", "2026-12-16"],
    ["end before start", "2026-12-20", "2026-12-19"],
    ["15 days", "2026-12-16", "2026-12-30"],
    ["more than 60 days ahead", "2027-02-14", "2027-02-15"],
  ])("%s is INVALID_INPUT", async (_n, start, end) => {
    const { b, toolId } = await world();
    await expectAppError(request(b.client, toolId, start, end), "INVALID_INPUT");
  });

  test("14 days and exactly 60 days ahead are accepted", async () => {
    const { b, c, toolId } = await world();
    await request(b.client, toolId, "2026-12-16", "2026-12-29");
    await request(c.client, toolId, "2027-02-13", "2027-02-13");
  });

  test("starting today is accepted", async () => {
    const { b, toolId } = await world();
    await request(b.client, toolId, TODAY, TODAY);
  });
});

describe("conflicts", () => {
  test("request overlapping an approved loan is a CONFLICT", async () => {
    const { a, b, c, toolId } = await world();
    const loan = await request(b.client, toolId, "2026-12-20", "2026-12-22");
    await a.client.mutation(api.loans.approve, { loanId: loan });
    await expectAppError(request(c.client, toolId, "2026-12-22", "2026-12-24"), "CONFLICT");
    await request(c.client, toolId, "2026-12-23", "2026-12-24");
  });

  test("approving the second of two overlapping pending requests is a CONFLICT", async () => {
    const { a, b, c, toolId } = await world();
    const l1 = await request(b.client, toolId, "2026-12-20", "2026-12-22");
    const l2 = await request(c.client, toolId, "2026-12-21", "2026-12-23");
    await a.client.mutation(api.loans.approve, { loanId: l1 });
    await expectAppError(a.client.mutation(api.loans.approve, { loanId: l2 }), "CONFLICT");
  });

  test("duplicate open request for the same tool is a CONFLICT", async () => {
    const { b, toolId } = await world();
    await request(b.client, toolId, "2026-12-20", "2026-12-21");
    await expectAppError(request(b.client, toolId, "2026-12-25", "2026-12-26"), "CONFLICT");
  });
});

describe("state machine", () => {
  test("illegal transitions are CONFLICT", async () => {
    const { t, a, b, toolId } = await world();
    const declined = await request(b.client, toolId, "2026-12-20", "2026-12-21");
    await a.client.mutation(api.loans.decline, { loanId: declined });
    await expectAppError(a.client.mutation(api.loans.approve, { loanId: declined }), "CONFLICT");

    const approved = await request(b.client, toolId, "2026-12-22", "2026-12-23");
    await a.client.mutation(api.loans.approve, { loanId: approved });
    await expectAppError(a.client.mutation(api.loans.decline, { loanId: approved }), "CONFLICT");
    await expectAppError(a.client.mutation(api.loans.markReturned, { loanId: approved }), "CONFLICT");

    const requested = await request(b.client, toolId, "2026-12-27", "2026-12-28");
    await expectAppError(a.client.mutation(api.loans.markReturned, { loanId: requested }), "CONFLICT");

    const tool2 = await createTool(a.client, { name: "Saw" });
    const now = await request(b.client, tool2, TODAY, "2026-12-16");
    await a.client.mutation(api.loans.approve, { loanId: now });
    await a.client.mutation(api.loans.markReturned, { loanId: now });
    await expectAppError(b.client.mutation(api.loans.cancel, { loanId: now }), "CONFLICT");
    expect((await t.run((ctx) => ctx.db.get(now)))?.status).toBe("returned");
  });

  test("approving an expired request is a CONFLICT", async () => {
    const { a, b, toolId } = await world();
    const loan = await request(b.client, toolId, "2026-12-15", "2026-12-16");
    vi.setSystemTime(new Date("2026-12-17T10:00:00.000Z"));
    await expectAppError(a.client.mutation(api.loans.approve, { loanId: loan }), "CONFLICT");
  });

  test("happy path: request, approve, return", async () => {
    const { t, a, b, toolId } = await world();
    const loan = await request(b.client, toolId, "2026-12-20", "2026-12-22");
    await a.client.mutation(api.loans.approve, { loanId: loan });
    vi.setSystemTime(new Date("2026-12-21T10:00:00.000Z"));
    await a.client.mutation(api.loans.markReturned, { loanId: loan });
    const doc = await t.run((ctx) => ctx.db.get(loan));
    expect(doc?.status).toBe("returned");
    expect(doc?.returnedBy).toBe(a.id);
  });

  test("borrower can cancel a not-yet-started approved loan but not a started one", async () => {
    const { a, b, toolId } = await world();
    const future = await request(b.client, toolId, "2026-12-20", "2026-12-21");
    await a.client.mutation(api.loans.approve, { loanId: future });
    await b.client.mutation(api.loans.cancel, { loanId: future });
    const started = await request(b.client, toolId, TODAY, "2026-12-16");
    await a.client.mutation(api.loans.approve, { loanId: started });
    await expectAppError(b.client.mutation(api.loans.cancel, { loanId: started }), "CONFLICT");
  });
});

describe("outbox", () => {
  const PAYLOAD_KEYS = ["dates", "eventId", "link", "loanId", "occurredAt", "recipient", "tool", "type", "v"];

  test("each transition inserts one correctly shaped row", async () => {
    const { t, a, b, toolId } = await world();
    const NOTE = "please keep this private";
    const l1 = await request(b.client, toolId, "2026-12-20", "2026-12-21", NOTE);
    let rows = await outbox(t);
    expect(rows).toHaveLength(1);
    expect(rows[0].payload.type).toBe("loan.requested");
    expect(rows[0].payload.recipient.role).toBe("owner");

    await a.client.mutation(api.loans.approve, { loanId: l1 });
    rows = await outbox(t);
    expect(rows).toHaveLength(2);
    expect(rows[1].payload.type).toBe("loan.approved");
    expect(rows[1].payload.recipient.role).toBe("borrower");

    const l2 = await request(b.client, toolId, "2026-12-25", "2026-12-26");
    await a.client.mutation(api.loans.decline, { loanId: l2, reason: "secret reason" });
    rows = await outbox(t);
    expect(rows).toHaveLength(4);
    expect(rows[3].payload.type).toBe("loan.declined");
    expect(rows[3].payload.recipient.role).toBe("borrower");

    await b.client.mutation(api.loans.cancel, { loanId: l1 });
    rows = await outbox(t);
    expect(rows).toHaveLength(5);
    expect(rows[4].payload.type).toBe("loan.cancelled");
    expect(rows[4].payload.recipient.role).toBe("owner");

    const tool2 = await createTool(a.client, { name: "Saw" });
    const l3 = await request(b.client, tool2, TODAY, "2026-12-16");
    await a.client.mutation(api.loans.approve, { loanId: l3 });
    await a.client.mutation(api.loans.markReturned, { loanId: l3 });
    rows = await outbox(t);
    expect(rows).toHaveLength(8);
    expect(rows[7].payload.type).toBe("loan.returned");
    expect(rows[7].payload.recipient.role).toBe("borrower");

    for (const row of rows) {
      const p = row.payload;
      expect(Object.keys(p).sort()).toEqual(PAYLOAD_KEYS);
      expect(Object.keys(p.recipient).sort()).toEqual(["firstName", "role"]);
      expect(Object.keys(p.tool)).toEqual(["name"]);
      expect(p.link).toBe(`https://lendloop.test/loans/${row.loanId}`);
      expect(p.loanId).toBe(row.loanId);
      expect(p.eventId).toBe(row.eventId);
      const json = JSON.stringify(p);
      expect(json).not.toContain(NOTE);
      expect(json).not.toContain("secret reason");
    }
  });

  test("tool names are neutralised for Discord", async () => {
    const { t, b, toolId } = await world("@everyone `x`");
    await request(b.client, toolId, "2026-12-20", "2026-12-21");
    const [row] = await outbox(t);
    expect(row.payload.tool.name).not.toContain("@");
    expect(row.payload.tool.name).not.toContain("`");
    expect(row.payload.tool.name).toContain("everyone");
  });
});
