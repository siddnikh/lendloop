import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { verifySignature } from "../../convex/lib/hmac";
import { BACKOFF_MS, CONFIRM_WITHIN_MS, MAX_ATTEMPTS } from "../../convex/outbox";
import {
  TEST_ENV,
  createTool,
  drainScheduled,
  expectAppError,
  setupTest,
  signIn,
  teardownTest,
  type T,
} from "./setup";

afterEach(teardownTest);

function respond(...statuses: (number | "network")[]) {
  let i = 0;
  return async () => {
    const status = statuses[Math.min(i++, statuses.length - 1)];
    if (status === "network") throw new TypeError("fetch failed");
    return new Response("{}", { status });
  };
}

async function requestLoan(t: T) {
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const toolId = await createTool(alice.client);
  const loanId = await bob.client.mutation(api.loans.request, {
    toolId,
    startDate: "2026-12-16",
    endDate: "2026-12-17",
  });
  return { alice, bob, toolId, loanId };
}

async function outboxRows(t: T) {
  return t.run((ctx) => ctx.db.query("webhookOutbox").collect());
}

async function failureEvents(t: T) {
  return t.run((ctx) =>
    ctx.db
      .query("automationEvents")
      .withIndex("by_kind_status", (q) => q.eq("kind", "delivery_failure").eq("status", "failed"))
      .collect(),
  );
}

describe("outbox delivery", () => {
  test("delivers a signed request whose bytes match the stored payload", async () => {
    const { t, fetchMock } = setupTest();
    await requestLoan(t);
    await drainScheduled(t);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(TEST_ENV.N8N_REQUEST_WEBHOOK_URL);
    const headers = init!.headers as Record<string, string>;
    const body = init!.body as string;
    expect(headers["Content-Type"]).toBe("application/json");
    const verified = await verifySignature({
      secret: TEST_ENV.CONVEX_TO_N8N_HMAC_SECRET,
      method: "POST",
      path: "/webhook/lendloop/request-events",
      body,
      timestampHeader: headers["X-LendLoop-Timestamp"],
      signatureHeader: headers["X-LendLoop-Signature"],
    });
    expect(verified).toEqual({ ok: true });

    const [row] = await outboxRows(t);
    expect(JSON.parse(body)).toEqual(row.payload);
    expect(row).toMatchObject({ status: "delivered", attempts: 1, lastHttpStatus: 202 });
  });

  test("retries 503 with backoff and ends delivered", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const { t, fetchMock } = setupTest({ fetchImpl: respond(503, 503, "network", 200) });
    await requestLoan(t);

    vi.runOnlyPendingTimers();
    await t.finishInProgressScheduledFunctions();
    let [row] = await outboxRows(t);
    expect(row).toMatchObject({ status: "pending", attempts: 1, lastHttpStatus: 503 });
    expect(row.nextAttemptAt - row.updatedAt).toBe(BACKOFF_MS[0]);

    await drainScheduled(t);
    [row] = await outboxRows(t);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(row).toMatchObject({ status: "delivered", attempts: 4, lastHttpStatus: 200 });
    expect(row.lastError).toBeUndefined();
    expect(await failureEvents(t)).toHaveLength(0);
  });

  test("a 401 goes dead after one attempt and logs one delivery_failure", async () => {
    const { t, fetchMock } = setupTest({ fetchImpl: respond(401) });
    const { loanId, bob } = await requestLoan(t);
    await drainScheduled(t);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [row] = await outboxRows(t);
    expect(row).toMatchObject({ status: "dead", attempts: 1, lastHttpStatus: 401 });
    const failures = await failureEvents(t);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      idempotencyKey: `outbox-dead:${row.eventId}`,
      loanId,
      channel: "n8n",
    });
    const activity = await bob.client.query(api.activity.forLoan, { loanId });
    expect(activity.map((a) => a.kind)).toEqual(["delivery_failure"]);
  });

  test("gives up after the maximum number of attempts", async () => {
    const { t, fetchMock } = setupTest({ fetchImpl: respond(500) });
    await requestLoan(t);
    await drainScheduled(t);
    expect(fetchMock).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    const [row] = await outboxRows(t);
    expect(row).toMatchObject({ status: "dead", attempts: MAX_ATTEMPTS });
    expect(await failureEvents(t)).toHaveLength(1);
  });

  test("running deliver twice for the same row sends only once", async () => {
    const { t, fetchMock } = setupTest();
    await requestLoan(t);
    const [row] = await outboxRows(t);
    await t.action(internal.outbox.deliver, { outboxId: row._id });
    await t.action(internal.outbox.deliver, { outboxId: row._id });
    await drainScheduled(t);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("an admin can retry a dead row and it then delivers", async () => {
    const { t, fetchMock } = setupTest({ fetchImpl: respond(401, 202) });
    const admin = await signIn(t, "Ada", { email: "admin@example.com" });
    await requestLoan(t);
    await drainScheduled(t);
    const [dead] = await outboxRows(t);
    expect(dead.status).toBe("dead");

    const health = await admin.client.query(api.admin.integrationHealth, {});
    expect(health.outbox.dead).toBe(1);
    expect(health.dead[0].id).toBe(dead._id);

    await admin.client.mutation(api.admin.retryOutbox, { outboxId: dead._id });
    await drainScheduled(t);
    const [row] = await outboxRows(t);
    expect(row).toMatchObject({ status: "delivered", attempts: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("the sweeper recovers a row stuck in delivering", async () => {
    const { t, fetchMock } = setupTest();
    await requestLoan(t);
    const [row] = await outboxRows(t);
    await t.mutation(internal.outbox.claim, { outboxId: row._id as Id<"webhookOutbox"> });
    await drainScheduled(t);
    expect(fetchMock).toHaveBeenCalledTimes(0);

    vi.advanceTimersByTime(6 * 60_000);
    expect(await t.mutation(internal.outbox.sweep, {})).toMatchObject({ rescheduled: 1 });
    await drainScheduled(t);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [after] = await outboxRows(t);
    expect(after).toMatchObject({ status: "delivered", attempts: 2 });
  });
});

describe("delivery hardening", () => {
  test("a 404 from n8n (workflow being re-published) is retried, not dead-lettered", async () => {
    const { t, fetchMock } = setupTest({ fetchImpl: respond(404, 202) });
    await requestLoan(t);
    await drainScheduled(t);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [row] = await outboxRows(t);
    expect(row).toMatchObject({ status: "delivered", attempts: 2 });
    expect(await failureEvents(t)).toHaveLength(0);
  });

  test("other client errors stay terminal", async () => {
    for (const status of [400, 403, 410, 413, 422]) {
      const { t, fetchMock } = setupTest({ fetchImpl: respond(status) });
      await requestLoan(t);
      await drainScheduled(t);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect((await outboxRows(t))[0].status).toBe("dead");
      teardownTest();
    }
  });

  test("the outbound request refuses redirects", async () => {
    const { t, fetchMock } = setupTest();
    await requestLoan(t);
    await drainScheduled(t);
    expect(fetchMock.mock.calls[0][1]?.redirect).toBe("error");
  });

  test("the sweeper dead-letters a stuck row that has used all its attempts", async () => {
    const { t, fetchMock } = setupTest();
    await requestLoan(t);
    const [row] = await outboxRows(t);
    await t.run((ctx) =>
      ctx.db.patch(row._id, { status: "delivering", attempts: MAX_ATTEMPTS, claimedAt: Date.now() }),
    );
    vi.advanceTimersByTime(6 * 60_000);
    expect(await t.mutation(internal.outbox.sweep, {})).toMatchObject({ rescheduled: 0, deadLettered: 1 });
    await drainScheduled(t);
    expect(await t.mutation(internal.outbox.sweep, {})).toMatchObject({ rescheduled: 0, deadLettered: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(0);
    expect((await outboxRows(t))[0].status).toBe("dead");
    expect(await failureEvents(t)).toHaveLength(1);
  });
});

describe("delivery confirmation", () => {
  async function deliveredRow(t: T) {
    const ids = await requestLoan(t);
    await drainScheduled(t);
    const [row] = await outboxRows(t);
    expect(row.status).toBe("delivered");
    return { ...ids, row };
  }

  async function writeBack(t: T, row: { eventId: string; loanId: string }, status: "sent" | "failed") {
    return t.mutation(internal.n8nEndpoints.recordAutomationEvent, {
      idempotencyKey: `notify:${row.eventId}`,
      kind: "notification",
      status,
      channel: "discord",
      eventId: row.eventId,
      loanId: row.loanId,
      n8nExecutionId: "exec-1",
    });
  }

  test("a delivered row never confirmed by n8n is flagged once and shows on the health page", async () => {
    const { t } = setupTest();
    const admin = await signIn(t, "Ada", { email: "admin@example.com" });
    const { row, loanId, bob } = await deliveredRow(t);

    vi.advanceTimersByTime(CONFIRM_WITHIN_MS - 60_000);
    expect(await t.mutation(internal.outbox.sweep, {})).toMatchObject({ unconfirmed: 0 });
    vi.advanceTimersByTime(2 * 60_000);
    expect(await t.mutation(internal.outbox.sweep, {})).toMatchObject({ unconfirmed: 1 });
    expect(await t.mutation(internal.outbox.sweep, {})).toMatchObject({ unconfirmed: 0 });

    const failures = await failureEvents(t);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({ idempotencyKey: `outbox-unconfirmed:${row.eventId}`, loanId });
    const activity = await bob.client.query(api.activity.forLoan, { loanId });
    expect(activity.map((a) => a.kind)).toEqual(["delivery_failure"]);
    const health = await admin.client.query(api.admin.integrationHealth, {});
    expect(health.outbox.unconfirmed).toBe(1);
    expect(health.unconfirmed.map((u) => u.id)).toEqual([row._id]);
  });

  test("a confirmed row is not flagged", async () => {
    const { t } = setupTest();
    const { row } = await deliveredRow(t);
    await writeBack(t, row, "sent");
    vi.advanceTimersByTime(CONFIRM_WITHIN_MS + 60_000);
    expect(await t.mutation(internal.outbox.sweep, {})).toMatchObject({ unconfirmed: 0 });
    expect(await failureEvents(t)).toHaveLength(0);
  });

  test("a failed Discord write-back flags the row at once and a late success clears it", async () => {
    const { t } = setupTest();
    const admin = await signIn(t, "Ada", { email: "admin@example.com" });
    const { row, loanId, bob } = await deliveredRow(t);
    await writeBack(t, row, "failed");
    expect(await failureEvents(t)).toHaveLength(1);
    expect((await admin.client.query(api.admin.integrationHealth, {})).unconfirmed).toHaveLength(1);

    await writeBack(t, row, "sent");
    expect(await failureEvents(t)).toHaveLength(0);
    expect((await admin.client.query(api.admin.integrationHealth, {})).unconfirmed).toHaveLength(0);
    const activity = await bob.client.query(api.activity.forLoan, { loanId });
    expect(activity.map((a) => [a.kind, a.status])).toEqual([["notification", "sent"]]);
  });

  test("a late failed write-back after a confirmed send does not flag the notification", async () => {
    const { t } = setupTest();
    const admin = await signIn(t, "Ada", { email: "admin@example.com" });
    const { row, loanId, bob } = await deliveredRow(t);
    await writeBack(t, row, "sent");
    expect(await writeBack(t, row, "failed")).toEqual({ ok: true, result: "duplicate" });
    expect(await failureEvents(t)).toHaveLength(0);
    expect((await admin.client.query(api.admin.integrationHealth, {})).unconfirmed).toHaveLength(0);
    const activity = await bob.client.query(api.activity.forLoan, { loanId });
    expect(activity.map((a) => [a.kind, a.status])).toEqual([["notification", "sent"]]);
  });

  test("an admin can resend an unconfirmed row but not a confirmed one", async () => {
    const { t, fetchMock } = setupTest();
    const admin = await signIn(t, "Ada", { email: "admin@example.com" });
    const { row } = await deliveredRow(t);

    await expectAppError(admin.client.mutation(api.admin.retryOutbox, { outboxId: row._id }), "CONFLICT");

    vi.advanceTimersByTime(CONFIRM_WITHIN_MS + 60_000);
    await t.mutation(internal.outbox.sweep, {});
    await admin.client.mutation(api.admin.retryOutbox, { outboxId: row._id });
    await drainScheduled(t);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((await outboxRows(t))[0]).toMatchObject({ status: "delivered", attempts: 1 });
    expect(await failureEvents(t)).toHaveLength(0);

    await writeBack(t, row, "sent");
    await expectAppError(admin.client.mutation(api.admin.retryOutbox, { outboxId: row._id }), "CONFLICT");
  });

  test("retryAllDead re-queues every dead row and needs an admin", async () => {
    const { t, fetchMock } = setupTest({ fetchImpl: respond(401, 401, 202) });
    const admin = await signIn(t, "Ada", { email: "admin@example.com" });
    const { alice, bob } = await requestLoan(t);
    const ladder = await createTool(alice.client, { name: "Ladder" });
    await bob.client.mutation(api.loans.request, { toolId: ladder, startDate: "2026-12-20", endDate: "2026-12-21" });
    await drainScheduled(t);
    expect((await outboxRows(t)).map((r) => r.status)).toEqual(["dead", "dead"]);

    await expectAppError(bob.client.mutation(api.admin.retryAllDead, {}), "FORBIDDEN");
    expect(await admin.client.mutation(api.admin.retryAllDead, {})).toEqual({ retried: 2, remaining: false });
    await drainScheduled(t);
    expect((await outboxRows(t)).map((r) => r.status)).toEqual(["delivered", "delivered"]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});

describe("ops alerts", () => {
  const OPS_URL = "https://discord.test/api/webhooks/ops";

  // Ops alerts share the fetch stub, so n8n answers are matched by URL, not by call order.
  function n8nResponds(...statuses: number[]) {
    let i = 0;
    return async (url: string | URL | Request) =>
      String(url) === OPS_URL
        ? new Response(null, { status: 204 })
        : new Response("{}", { status: statuses[Math.min(i++, statuses.length - 1)] });
  }
  const opsCalls = (fetchMock: { mock: { calls: unknown[][] } }) =>
    fetchMock.mock.calls.filter(([url]) => url === OPS_URL).length;

  test("a dead-lettered delivery alerts the ops webhook once, without mentions or embeds", async () => {
    const { t, fetchMock } = setupTest({ fetchImpl: respond(401) });
    vi.stubEnv("OPS_DISCORD_WEBHOOK_URL", OPS_URL);
    await requestLoan(t);
    await drainScheduled(t);

    const opsCalls = fetchMock.mock.calls.filter(([url]) => url === OPS_URL);
    expect(opsCalls).toHaveLength(1);
    const init = opsCalls[0][1]!;
    expect(init.redirect).toBe("error");
    const body = JSON.parse(init.body as string);
    expect(body.allowed_mentions).toEqual({ parse: [] });
    expect(body.flags).toBe(4);
    const [row] = await outboxRows(t);
    expect(body.content).toContain(row.eventId);
    expect(body.content).not.toContain("Alice");
    expect(body.content).not.toContain("Cordless drill");
  });

  test("a retry that delivers clears the dead-letter failure", async () => {
    const { t, fetchMock } = setupTest({ fetchImpl: n8nResponds(401, 202) });
    vi.stubEnv("OPS_DISCORD_WEBHOOK_URL", OPS_URL);
    const admin = await signIn(t, "Ada", { email: "admin@example.com" });
    const { bob, loanId } = await requestLoan(t);
    await drainScheduled(t);
    expect(await failureEvents(t)).toHaveLength(1);

    const [dead] = await outboxRows(t);
    await admin.client.mutation(api.admin.retryOutbox, { outboxId: dead._id });
    await drainScheduled(t);
    expect((await outboxRows(t))[0].status).toBe("delivered");
    expect(await failureEvents(t)).toHaveLength(0);
    expect((await admin.client.query(api.admin.integrationHealth, {})).failures).toEqual([]);
    expect(await bob.client.query(api.activity.forLoan, { loanId })).toEqual([]);
    expect(opsCalls(fetchMock)).toBe(1);
  });

  test("a retry that dies again records and alerts again", async () => {
    const { t, fetchMock } = setupTest({ fetchImpl: n8nResponds(401) });
    vi.stubEnv("OPS_DISCORD_WEBHOOK_URL", OPS_URL);
    const admin = await signIn(t, "Ada", { email: "admin@example.com" });
    await requestLoan(t);
    await drainScheduled(t);
    const [first] = await failureEvents(t);

    vi.advanceTimersByTime(60_000);
    await admin.client.mutation(api.admin.retryAllDead, {});
    await drainScheduled(t);
    const failures = await failureEvents(t);
    expect(failures).toHaveLength(1);
    expect(failures[0].occurredAt).toBeGreaterThan(first.occurredAt);
    expect(opsCalls(fetchMock)).toBe(2);
  });

  test("a missed run alerts once per day", async () => {
    const { t, fetchMock } = setupTest();
    vi.stubEnv("OPS_DISCORD_WEBHOOK_URL", OPS_URL);
    await t.mutation(internal.maintenance.missedRunCheck, {});
    vi.advanceTimersByTime(27 * 3_600_000);
    await t.mutation(internal.maintenance.missedRunCheck, {});
    await t.mutation(internal.maintenance.missedRunCheck, {});
    await drainScheduled(t);
    expect(fetchMock.mock.calls.filter(([url]) => url === OPS_URL)).toHaveLength(1);
  });

  test("without the ops webhook the failure is only recorded", async () => {
    const { t, fetchMock } = setupTest({ fetchImpl: respond(401) });
    await requestLoan(t);
    await drainScheduled(t);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await failureEvents(t)).toHaveLength(1);
  });
});

describe("maintenance", () => {
  test("missed-run check alerts once per day after 26 hours of silence", async () => {
    const { t } = setupTest();
    expect(await t.mutation(internal.maintenance.missedRunCheck, {})).toEqual({ missed: false });
    vi.advanceTimersByTime(25 * 3_600_000);
    expect(await t.mutation(internal.maintenance.missedRunCheck, {})).toEqual({ missed: false });
    vi.advanceTimersByTime(2 * 3_600_000);
    expect(await t.mutation(internal.maintenance.missedRunCheck, {})).toEqual({ missed: true });
    expect(await t.mutation(internal.maintenance.missedRunCheck, {})).toEqual({ missed: true });
    const rows = await t.run((ctx) =>
      ctx.db
        .query("automationEvents")
        .withIndex("by_kind_status", (q) => q.eq("kind", "missed_run"))
        .collect(),
    );
    expect(rows).toHaveLength(1);
  });

  test("retention removes old delivered outbox rows and keeps recent ones", async () => {
    const { t } = setupTest();
    await requestLoan(t);
    await drainScheduled(t);
    expect(await t.mutation(internal.maintenance.retention, {})).toEqual({ deleted: 0 });
    vi.advanceTimersByTime(31 * 86_400_000);
    expect(await t.mutation(internal.maintenance.retention, {})).toEqual({ deleted: 1 });
    expect(await outboxRows(t)).toHaveLength(0);
  });

  test("retention purges dead rows after 90 days", async () => {
    const { t } = setupTest({ fetchImpl: respond(401) });
    await requestLoan(t);
    await drainScheduled(t);
    vi.advanceTimersByTime(89 * 86_400_000);
    expect(await t.mutation(internal.maintenance.retention, {})).toEqual({ deleted: 0 });
    vi.advanceTimersByTime(2 * 86_400_000);
    expect(await t.mutation(internal.maintenance.retention, {})).toEqual({ deleted: 1 });
    expect(await outboxRows(t)).toHaveLength(0);
  });

  test("retention keeps going while it deletes full batches", async () => {
    const { t } = setupTest();
    await t.run(async (ctx) => {
      for (let i = 0; i < 1_200; i++) {
        await ctx.db.insert("automationEvents", {
          idempotencyKey: `missed-run:old-${i}`,
          kind: "missed_run",
          status: "failed",
          channel: "convex",
          occurredAt: Date.now(),
          updatedAt: Date.now(),
        });
      }
    });
    vi.advanceTimersByTime(181 * 86_400_000);
    expect(await t.mutation(internal.maintenance.retention, {})).toEqual({ deleted: 500 });
    await drainScheduled(t);
    expect(await t.run((ctx) => ctx.db.query("automationEvents").collect())).toHaveLength(0);
  });
});
