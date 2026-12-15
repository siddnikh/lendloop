import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { signRequest } from "../../convex/lib/hmac";
import {
  TEST_ENV,
  createTool,
  setupTest,
  signIn,
  teardownTest,
  type T,
} from "./setup";

const SECRET = TEST_ENV.N8N_TO_CONVEX_HMAC_SECRET;

async function signedFetch(
  t: T,
  method: "GET" | "POST",
  path: string,
  body = "",
  opts: { secret?: string; nowMs?: number; contentType?: string; signPath?: string } = {},
) {
  const headers = await signRequest({
    secret: opts.secret ?? SECRET,
    method,
    path: opts.signPath ?? path,
    body,
    nowMs: opts.nowMs,
  });
  return t.fetch(path, {
    method,
    headers: {
      ...headers,
      ...(method === "POST" ? { "Content-Type": opts.contentType ?? "application/json" } : {}),
    },
    body: method === "POST" ? body : undefined,
  });
}

async function overdueSetup(t: T) {
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const toolId = await createTool(alice.client, { name: "Hedge trimmer" });
  const loanId = await bob.client.mutation(api.loans.request, {
    toolId,
    startDate: "2026-12-15",
    endDate: "2026-12-16",
  });
  await alice.client.mutation(api.loans.approve, { loanId });
  vi.setSystemTime(new Date("2026-12-19T08:00:00.000Z"));
  return { alice, bob, toolId, loanId };
}

function reminderBody(loanId: Id<"loans">, date: string, status: "sent" | "failed", extra = {}) {
  return JSON.stringify({
    v: 1,
    reminderKey: `${loanId}:${date}`,
    loanId,
    status,
    channel: "discord",
    n8nExecutionId: "exec-1",
    ...extra,
  });
}

async function eventsFor(t: T, key: string) {
  return t.run((ctx) =>
    ctx.db
      .query("automationEvents")
      .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", key))
      .collect(),
  );
}

let t: T;
beforeEach(() => {
  t = setupTest().t;
});
afterEach(teardownTest);

describe("signature checks on n8n endpoints", () => {
  test("a correctly signed GET returns 200", async () => {
    const res = await signedFetch(t, "GET", "/n8n/overdue-loans");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ v: 1, reminderDate: "2026-12-15", loans: [] });
  });

  test("unsigned, tampered, stale, wrong-direction and cross-endpoint requests get 401", async () => {
    const unsigned = await t.fetch("/n8n/overdue-loans", { method: "GET" });
    expect(unsigned.status).toBe(401);
    expect(await unsigned.json()).toEqual({ error: "unauthorized" });

    const stale = await signedFetch(t, "GET", "/n8n/overdue-loans", "", {
      nowMs: Date.now() - 301_000,
    });
    expect(stale.status).toBe(401);
    const future = await signedFetch(t, "GET", "/n8n/overdue-loans", "", {
      nowMs: Date.now() + 301_000,
    });
    expect(future.status).toBe(401);

    const otherSecret = await signedFetch(t, "GET", "/n8n/overdue-loans", "", {
      secret: TEST_ENV.CONVEX_TO_N8N_HMAC_SECRET,
    });
    expect(otherSecret.status).toBe(401);

    const crossPath = await signedFetch(t, "POST", "/n8n/automation-events", "{}", {
      signPath: "/n8n/reminder-status",
    });
    expect(crossPath.status).toBe(401);

    const body = '{"v":1}';
    const headers = await signRequest({ secret: SECRET, method: "POST", path: "/n8n/reminder-status", body });
    const tampered = await t.fetch("/n8n/reminder-status", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: '{"v":2}',
    });
    expect(tampered.status).toBe(401);
  });

  test("a replayed request inside the window is harmless, outside it is rejected", async () => {
    const { loanId } = await overdueSetup(t);
    const body = reminderBody(loanId, "2026-12-19", "sent");
    const headers = await signRequest({ secret: SECRET, method: "POST", path: "/n8n/reminder-status", body });
    const send = () =>
      t.fetch("/n8n/reminder-status", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body,
      });
    expect(await (await send()).json()).toEqual({ result: "recorded" });
    expect(await (await send()).json()).toEqual({ result: "duplicate" });
    vi.advanceTimersByTime(301_000);
    expect((await send()).status).toBe(401);
    expect(await eventsFor(t, `reminder:${loanId}:2026-12-19`)).toHaveLength(1);
  });

  test("non-JSON content type gets 400 and an oversized body gets 413", async () => {
    const wrongType = await signedFetch(t, "POST", "/n8n/reminder-status", "{}", {
      contentType: "text/plain",
    });
    expect(wrongType.status).toBe(400);
    const big = JSON.stringify({ v: 1, pad: "x".repeat(17 * 1024) });
    const tooBig = await signedFetch(t, "POST", "/n8n/reminder-status", big);
    expect(tooBig.status).toBe(413);
  });

  test("a signed but invalid body gets 400", async () => {
    const res = await signedFetch(t, "POST", "/n8n/reminder-status", "not json");
    expect(res.status).toBe(400);
    const extra = await signedFetch(t, "POST", "/n8n/reminder-status", JSON.stringify({ v: 1, extra: true }));
    expect(extra.status).toBe(400);
  });

  test("OPTIONS is not allowed", async () => {
    const res = await t.fetch("/n8n/overdue-loans", { method: "OPTIONS" });
    expect(res.status).toBe(405);
  });
});

describe("overdue loans and reminder write-backs", () => {
  test("overdue-loans returns only the minimal fields and records the heartbeat", async () => {
    const { loanId } = await overdueSetup(t);
    const res = await signedFetch(t, "GET", "/n8n/overdue-loans");
    const body = await res.json();
    expect(body).toEqual({
      v: 1,
      reminderDate: "2026-12-19",
      loans: [
        {
          loanId,
          reminderKey: `${loanId}:2026-12-19`,
          borrowerFirstName: "Bob",
          toolName: "Hedge trimmer",
          endDate: "2026-12-16",
          daysOverdue: 3,
          link: `https://lendloop.test/loans/${loanId}`,
        },
      ],
    });
    const state = await t.run((ctx) => ctx.db.query("integrationState").unique());
    expect(state?.lastOverdueFetchAt).toBe(Date.now());
  });

  test("a sent reminder hides the loan for the rest of the day and it returns the next day", async () => {
    const { loanId } = await overdueSetup(t);
    await signedFetch(t, "POST", "/n8n/reminder-status", reminderBody(loanId, "2026-12-19", "sent"));
    const sameDay = await (await signedFetch(t, "GET", "/n8n/overdue-loans")).json();
    expect(sameDay.loans).toEqual([]);

    vi.setSystemTime(new Date("2026-12-20T08:00:00.000Z"));
    const nextDay = await (await signedFetch(t, "GET", "/n8n/overdue-loans")).json();
    expect(nextDay.loans.map((l: { reminderKey: string }) => l.reminderKey)).toEqual([
      `${loanId}:2026-12-20`,
    ]);
  });

  test("a returned loan is not overdue", async () => {
    const { alice, loanId } = await overdueSetup(t);
    await alice.client.mutation(api.loans.markReturned, { loanId });
    const body = await (await signedFetch(t, "GET", "/n8n/overdue-loans")).json();
    expect(body.loans).toEqual([]);
  });

  test("failed then sent upgrades the record; sent then failed keeps sent", async () => {
    const { loanId } = await overdueSetup(t);
    const key = `reminder:${loanId}:2026-12-19`;
    const post = async (status: "sent" | "failed", extra = {}) =>
      (await signedFetch(t, "POST", "/n8n/reminder-status", reminderBody(loanId, "2026-12-19", status, extra))).json();

    expect(await post("failed", { error: "Discord 500" })).toEqual({ result: "recorded" });
    expect(await post("failed")).toEqual({ result: "duplicate" });
    expect(await post("sent")).toEqual({ result: "updated" });
    expect(await post("failed")).toEqual({ result: "duplicate" });
    const rows = await eventsFor(t, key);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("sent");
    expect(rows[0].kind).toBe("reminder");
  });

  test("a reminderKey that doesn't belong to the loanId is rejected", async () => {
    const { loanId, toolId } = await overdueSetup(t);
    const body = JSON.stringify({
      v: 1,
      reminderKey: `${toolId}:2026-12-19`,
      loanId,
      status: "sent",
      channel: "discord",
      n8nExecutionId: "exec-1",
    });
    expect((await signedFetch(t, "POST", "/n8n/reminder-status", body)).status).toBe(400);
  });

  test("error text is redacted before it is stored", async () => {
    const { loanId } = await overdueSetup(t);
    await signedFetch(
      t,
      "POST",
      "/n8n/reminder-status",
      reminderBody(loanId, "2026-12-19", "failed", {
        error: "POST https://discord.com/api/webhooks/123/SECRETTOKEN failed: token abcdefabcdefabcdefabcdefabcdef12",
      }),
    );
    const [row] = await eventsFor(t, `reminder:${loanId}:2026-12-19`);
    expect(row.detail).toContain("[url]");
    expect(row.detail).toContain("[redacted]");
    expect(row.detail).not.toContain("SECRETTOKEN");
    expect(row.detail).not.toContain("discord.com");
  });
});

describe("automation-events write-back", () => {
  async function notificationSetup() {
    const alice = await signIn(t, "Alice");
    const bob = await signIn(t, "Bob");
    const toolId = await createTool(alice.client);
    const loanId = await bob.client.mutation(api.loans.request, {
      toolId,
      startDate: "2026-12-16",
      endDate: "2026-12-17",
    });
    const outbox = await t.run((ctx) => ctx.db.query("webhookOutbox").first());
    return { loanId, eventId: outbox!.eventId, bob };
  }

  test("the same notification twice gives one record and shows in the loan activity", async () => {
    const { loanId, eventId, bob } = await notificationSetup();
    const body = JSON.stringify({
      v: 1,
      idempotencyKey: `notify:${eventId}`,
      kind: "notification",
      status: "sent",
      eventId,
      loanId,
      channel: "discord",
      workflow: "request-notification",
      n8nExecutionId: "exec-9",
    });
    expect(await (await signedFetch(t, "POST", "/n8n/automation-events", body)).json()).toEqual({ result: "recorded" });
    expect(await (await signedFetch(t, "POST", "/n8n/automation-events", body)).json()).toEqual({ result: "duplicate" });
    expect(await eventsFor(t, `notify:${eventId}`)).toHaveLength(1);
    const activity = await bob.client.query(api.activity.forLoan, { loanId });
    expect(activity).toEqual([
      { kind: "notification", status: "sent", channel: "discord", occurredAt: expect.any(Number) },
    ]);
  });

  test("an idempotencyKey that doesn't match the kind is rejected", async () => {
    const { loanId, eventId } = await notificationSetup();
    const body = JSON.stringify({
      v: 1,
      idempotencyKey: `reminder:${loanId}:2026-12-15`,
      kind: "notification",
      status: "sent",
      eventId,
      loanId,
      channel: "discord",
      n8nExecutionId: "exec-9",
    });
    expect((await signedFetch(t, "POST", "/n8n/automation-events", body)).status).toBe(400);
  });

  test("workflow errors are recorded once per execution", async () => {
    const body = JSON.stringify({
      v: 1,
      idempotencyKey: "n8n-error:77",
      kind: "workflow_error",
      status: "failed",
      channel: "n8n",
      workflow: "LendLoop Overdue Reminders",
      n8nExecutionId: "77",
      error: "Discord node failed",
    });
    expect(await (await signedFetch(t, "POST", "/n8n/automation-events", body)).json()).toEqual({ result: "recorded" });
    expect(await (await signedFetch(t, "POST", "/n8n/automation-events", body)).json()).toEqual({ result: "duplicate" });
    expect(await eventsFor(t, "n8n-error:77")).toHaveLength(1);
  });

  test("an unknown loanId is rejected", async () => {
    const body = JSON.stringify({
      v: 1,
      idempotencyKey: "notify:e1",
      kind: "notification",
      status: "sent",
      eventId: "e1",
      loanId: "not-a-loan-id",
      channel: "discord",
      n8nExecutionId: "1",
    });
    expect((await signedFetch(t, "POST", "/n8n/automation-events", body)).status).toBe(400);
  });
});
