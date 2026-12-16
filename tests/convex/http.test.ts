import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { signRequest } from "../../convex/lib/hmac";
import { OVERDUE_BATCH_LIMIT } from "../../convex/n8nEndpoints";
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

describe("reminder write-backs are cross-checked", () => {
  test("a key for another day is rejected, apart from yesterday just after midnight", async () => {
    const { loanId } = await overdueSetup(t);
    const post = (date: string) =>
      signedFetch(t, "POST", "/n8n/reminder-status", reminderBody(loanId, date, "sent"));
    expect((await post("2026-12-20")).status).toBe(400);
    expect((await post("2026-12-18")).status).toBe(400);
    expect(await eventsFor(t, `reminder:${loanId}:2026-12-18`)).toHaveLength(0);

    vi.setSystemTime(new Date("2026-12-20T00:10:00.000Z"));
    expect((await post("2026-12-19")).status).toBe(200);
  });

  test("a loan that is no longer overdue is acknowledged but not recorded", async () => {
    const { alice, loanId } = await overdueSetup(t);
    await alice.client.mutation(api.loans.markReturned, { loanId });
    const res = await signedFetch(t, "POST", "/n8n/reminder-status", reminderBody(loanId, "2026-12-19", "sent"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: "ignored" });
    expect(await eventsFor(t, `reminder:${loanId}:2026-12-19`)).toHaveLength(0);
  });
});

describe("overdue batches with a backlog", () => {
  async function seedOverdue(count: number) {
    return t.run(async (ctx) => {
      const now = Date.now();
      const user = (name: string) =>
        ctx.db.insert("users", {
          tokenIdentifier: `test|${name}`,
          clerkUserId: name,
          firstName: name,
          role: "user",
          trustedLender: false,
          createdAt: now,
          lastSeenAt: now,
        });
      const ownerId = await user("Owner");
      const borrowerId = await user("Borrower");
      const toolId = await ctx.db.insert("tools", {
        ownerId,
        name: "Saw",
        category: "hand_tools",
        condition: "good",
        description: "",
        listingStatus: "active",
        createdAt: now,
        updatedAt: now,
      });
      const ids: Id<"loans">[] = [];
      for (let i = 0; i < count; i++) {
        const day = String(1 + (i % 28)).padStart(2, "0");
        ids.push(
          await ctx.db.insert("loans", {
            toolId,
            ownerId,
            borrowerId,
            startDate: `2026-11-${day}`,
            endDate: `2026-11-${day}`,
            status: "approved",
            requestedAt: now,
          }),
        );
      }
      return ids;
    });
  }

  async function fetchAndSend() {
    const body = await (await signedFetch(t, "GET", "/n8n/overdue-loans")).json();
    for (const loan of body.loans as { loanId: string; reminderKey: string }[]) {
      await t.mutation(internal.n8nEndpoints.recordReminder, {
        reminderKey: loan.reminderKey,
        loanId: loan.loanId,
        status: "sent",
        n8nExecutionId: "exec",
      });
    }
    return (body.loans as { loanId: string }[]).map((l) => l.loanId);
  }

  test("loans left out of a full batch go first the next day", async () => {
    const ids = await seedOverdue(OVERDUE_BATCH_LIMIT + 5);
    const day1 = await fetchAndSend();
    expect(day1).toHaveLength(OVERDUE_BATCH_LIMIT);
    const missed = ids.filter((id) => !day1.includes(id));
    expect(missed).toHaveLength(5);

    vi.setSystemTime(new Date("2026-12-16T08:00:00.000Z"));
    const day2 = await fetchAndSend();
    expect(day2.slice(0, 5).sort()).toEqual([...missed].sort());
  });
});

describe("notification pre-send check", () => {
  async function eventSetup() {
    const alice = await signIn(t, "Alice");
    const bob = await signIn(t, "Bob");
    const toolId = await createTool(alice.client);
    const loanId = await bob.client.mutation(api.loans.request, {
      toolId,
      startDate: "2026-12-16",
      endDate: "2026-12-17",
    });
    const outbox = await t.run((ctx) => ctx.db.query("webhookOutbox").first());
    return { loanId, eventId: outbox!.eventId };
  }
  const check = (eventId: string, loanId: string) =>
    signedFetch(t, "POST", "/n8n/notification-check", JSON.stringify({ v: 1, eventId, loanId }));
  const notify = (eventId: string, loanId: string, status: "sent" | "failed") =>
    signedFetch(
      t,
      "POST",
      "/n8n/automation-events",
      JSON.stringify({
        v: 1,
        idempotencyKey: `notify:${eventId}`,
        kind: "notification",
        status,
        eventId,
        loanId,
        channel: "discord",
        n8nExecutionId: "exec-1",
      }),
    );

  test("says send until a sent write-back exists, then says skip", async () => {
    const { loanId, eventId } = await eventSetup();
    expect(await (await check(eventId, loanId)).json()).toEqual({ send: true });
    await notify(eventId, loanId, "failed");
    expect(await (await check(eventId, loanId)).json()).toEqual({ send: true });
    await notify(eventId, loanId, "sent");
    expect(await (await check(eventId, loanId)).json()).toEqual({ send: false });
  });

  test("an event Convex never sent, or with the wrong loan, is rejected", async () => {
    const { loanId, eventId } = await eventSetup();
    const other = await t.run((ctx) => ctx.db.query("tools").first());
    expect((await check("3a088b4a-fbce-45f3-8db3-2bc94c7ace8a", loanId)).status).toBe(400);
    expect((await check(eventId, other!._id)).status).toBe(400);
  });

  test("the check needs a valid signature", async () => {
    const { loanId, eventId } = await eventSetup();
    const res = await signedFetch(
      t,
      "POST",
      "/n8n/notification-check",
      JSON.stringify({ v: 1, eventId, loanId }),
      { secret: TEST_ENV.CONVEX_TO_N8N_HMAC_SECRET },
    );
    expect(res.status).toBe(401);
  });

  test("a tool.available event is checked and confirmed like a loan event, off the loan's activity", async () => {
    const alice = await signIn(t, "Alice");
    const bob = await signIn(t, "Bob");
    const carol = await signIn(t, "Carol");
    const toolId = await createTool(alice.client);
    const loanId = await bob.client.mutation(api.loans.request, {
      toolId,
      startDate: "2026-12-15",
      endDate: "2026-12-15",
    });
    await alice.client.mutation(api.loans.approve, { loanId });
    await carol.client.mutation(api.watches.watch, { toolId });
    await alice.client.mutation(api.loans.markReturned, { loanId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const row = (await t.run((ctx) => ctx.db.query("webhookOutbox").collect())).find(
      (r) => r.eventType === "tool.available",
    )!;
    expect(await (await check(row.eventId, loanId)).json()).toEqual({ send: true });
    expect((await notify(row.eventId, loanId, "sent")).status).toBe(200);
    expect(await (await check(row.eventId, loanId)).json()).toEqual({ send: false });
    const [event] = await eventsFor(t, `notify:${row.eventId}`);
    expect(event.status).toBe("sent");
    expect(event.loanId).toBeUndefined();
    const activity = await bob.client.query(api.activity.forLoan, { loanId });
    expect(activity.filter((a) => a.kind === "notification")).toEqual([]);
  });

  test("a notification write-back must match an outbox event and its loan", async () => {
    const { loanId, eventId } = await eventSetup();
    const second = await t.run((ctx) => ctx.db.query("loans").first());
    expect((await notify("3a088b4a-fbce-45f3-8db3-2bc94c7ace8a", loanId, "sent")).status).toBe(400);
    const otherLoan = await t.run(async (ctx) => {
      const loan = second!;
      const { _id, _creationTime, ...rest } = loan;
      void _id;
      void _creationTime;
      return ctx.db.insert("loans", { ...rest, status: "declined" });
    });
    expect((await notify(eventId, otherLoan, "sent")).status).toBe(400);
    expect((await notify(eventId, loanId, "sent")).status).toBe(200);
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
