import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { verifySignature } from "../../convex/lib/hmac";
import { BACKOFF_MS, MAX_ATTEMPTS } from "../../convex/outbox";
import {
  TEST_ENV,
  createTool,
  drainScheduled,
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
    const { t, fetchMock } = setupTest({ fetchImpl: respond(404, 202) });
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
    expect(await t.mutation(internal.outbox.sweep, {})).toEqual({ rescheduled: 1 });
    await drainScheduled(t);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [after] = await outboxRows(t);
    expect(after).toMatchObject({ status: "delivered", attempts: 2 });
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
});
