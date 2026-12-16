import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { MAX_ACTIVE_WATCHES } from "../../convex/watches";
import {
  TODAY,
  createTool,
  drainScheduled,
  expectAppError,
  setupTest,
  signIn,
  teardownTest,
  type T,
} from "./setup";

afterEach(teardownTest);

type Client = Awaited<ReturnType<typeof signIn>>["client"];

const at = (day: string) => vi.setSystemTime(new Date(`${day}T10:00:00.000Z`));

async function world() {
  const { t, fetchMock } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const carol = await signIn(t, "Carol");
  const toolId = await createTool(alice.client, { name: "Hedge trimmer" });
  return { t, fetchMock, alice, bob, carol, toolId };
}

async function book(owner: Client, borrower: Client, toolId: Id<"tools">, start: string, end: string) {
  const loanId = await borrower.mutation(api.loans.request, { toolId, startDate: start, endDate: end });
  await owner.mutation(api.loans.approve, { loanId });
  return loanId;
}

async function availableEvents(t: T) {
  return (await t.run((ctx) => ctx.db.query("webhookOutbox").collect())).filter(
    (r) => r.eventType === "tool.available",
  );
}

describe("availability detail and blocked ranges", () => {
  test("a free tool is available with nothing blocked", async () => {
    const { bob, toolId } = await world();
    const detail = await bob.client.query(api.tools.get, { toolId });
    expect(detail.availabilityDetail).toEqual({ status: "available" });
    expect(detail.blockedRanges).toEqual([]);
    expect(detail.availability).toBe("available");
  });

  test("a future booking is booked_soon with its start date, and blocks its dates", async () => {
    const { alice, bob, carol, toolId } = await world();
    await book(alice.client, bob.client, toolId, "2026-12-20", "2026-12-22");
    const detail = await carol.client.query(api.tools.get, { toolId });
    expect(detail.availability).toBe("booked");
    expect(detail.availabilityDetail).toEqual({ status: "booked_soon", bookedFrom: "2026-12-20" });
    expect(detail.blockedRanges).toEqual([{ start: "2026-12-20", end: "2026-12-22", reason: "booked" }]);
    const card = (await carol.client.query(api.tools.list, {}))[0];
    expect(card.availabilityDetail).toEqual({ status: "booked_soon", bookedFrom: "2026-12-20" });
  });

  test("on loan says the day after it's due back", async () => {
    const { alice, bob, carol, toolId } = await world();
    await book(alice.client, bob.client, toolId, TODAY, "2026-12-16");
    expect((await carol.client.query(api.tools.get, { toolId })).availabilityDetail).toEqual({
      status: "on_loan",
      backOn: "2026-12-17",
    });
  });

  test("back-on skips a booking that follows straight on", async () => {
    const { alice, bob, carol, toolId } = await world();
    await book(alice.client, bob.client, toolId, TODAY, "2026-12-16");
    await book(alice.client, carol.client, toolId, "2026-12-17", "2026-12-18");
    const detail = await bob.client.query(api.tools.get, { toolId });
    expect(detail.availabilityDetail).toEqual({ status: "on_loan", backOn: "2026-12-19" });
    expect(detail.blockedRanges.map((r) => [r.start, r.end, r.reason])).toEqual([
      [TODAY, "2026-12-16", "booked"],
      ["2026-12-17", "2026-12-18", "booked"],
    ]);
  });

  test("an overdue loan has no back date and blocks only today, matching what request accepts", async () => {
    const { alice, bob, carol, toolId } = await world();
    await book(alice.client, bob.client, toolId, TODAY, "2026-12-16");
    at("2026-12-18");
    const detail = await carol.client.query(api.tools.get, { toolId });
    expect(detail.availabilityDetail).toEqual({ status: "on_loan" });
    expect(detail.blockedRanges).toEqual([{ start: "2026-12-18", end: "2026-12-18", reason: "overdue" }]);
    await expectAppError(
      carol.client.mutation(api.loans.request, { toolId, startDate: "2026-12-18", endDate: "2026-12-18" }),
      "CONFLICT",
    );
    await carol.client.mutation(api.loans.request, { toolId, startDate: "2026-12-19", endDate: "2026-12-19" });
  });

  test("the viewer's own open request shows as your_request, and nobody else's does", async () => {
    const { bob, carol, toolId } = await world();
    await bob.client.mutation(api.loans.request, { toolId, startDate: "2026-12-20", endDate: "2026-12-21" });
    expect((await bob.client.query(api.tools.get, { toolId })).blockedRanges).toEqual([
      { start: "2026-12-20", end: "2026-12-21", reason: "your_request" },
    ]);
    expect((await carol.client.query(api.tools.get, { toolId })).blockedRanges).toEqual([]);
  });

  test("blocked ranges carry no identity", async () => {
    const { alice, bob, carol, toolId } = await world();
    await book(alice.client, bob.client, toolId, "2026-12-20", "2026-12-21");
    const [range] = (await carol.client.query(api.tools.get, { toolId })).blockedRanges;
    expect(Object.keys(range).sort()).toEqual(["end", "reason", "start"]);
  });
});

describe("watching a tool", () => {
  test("watch and unwatch are idempotent and show on the card and detail", async () => {
    const { bob, toolId } = await world();
    expect((await bob.client.query(api.tools.get, { toolId })).watching).toBe(false);
    await bob.client.mutation(api.watches.watch, { toolId });
    await bob.client.mutation(api.watches.watch, { toolId });
    expect((await bob.client.query(api.tools.get, { toolId })).watching).toBe(true);
    expect((await bob.client.query(api.tools.list, {}))[0].watching).toBe(true);
    await bob.client.mutation(api.watches.unwatch, { toolId });
    await bob.client.mutation(api.watches.unwatch, { toolId });
    expect((await bob.client.query(api.tools.get, { toolId })).watching).toBe(false);
  });

  test("an owner can't watch their own tool and a removed tool can't be watched", async () => {
    const { alice, bob, toolId } = await world();
    await expectAppError(alice.client.mutation(api.watches.watch, { toolId }), "FORBIDDEN");
    await alice.client.mutation(api.tools.remove, { toolId });
    await expectAppError(bob.client.mutation(api.watches.watch, { toolId }), "NOT_FOUND");
  });

  test("active watches are capped per user", async () => {
    const { t, bob } = await world();
    const owner = await signIn(t, "Owen");
    const ids: Id<"tools">[] = [];
    for (let i = 0; i <= MAX_ACTIVE_WATCHES; i++) {
      ids.push(await t.run((ctx) =>
        ctx.db.insert("tools", {
          ownerId: owner.id,
          name: `Tool ${i}`,
          category: "other",
          condition: "good",
          description: "",
          listingStatus: "active",
          createdAt: 0,
          updatedAt: 0,
        }),
      ));
    }
    for (const id of ids.slice(0, MAX_ACTIVE_WATCHES)) await bob.client.mutation(api.watches.watch, { toolId: id });
    await expectAppError(bob.client.mutation(api.watches.watch, { toolId: ids[MAX_ACTIVE_WATCHES] }), "LIMIT");
  });
});

describe("telling watchers a tool is free again", () => {
  test("a return notifies each watcher once, in the app and through the outbox", async () => {
    const { t, alice, bob, carol, toolId } = await world();
    const loanId = await book(alice.client, bob.client, toolId, TODAY, "2026-12-16");
    await carol.client.mutation(api.watches.watch, { toolId });
    await alice.client.mutation(api.loans.markReturned, { loanId });
    await drainScheduled(t);

    // Everyone also has a welcome, and Bob, the borrower, has his loan's own notifications.
    const availableFor = async (client: Client) =>
      (await client.query(api.notifications.listMine, {})).filter((n) => n.kind === "tool_available");
    const notes = await availableFor(carol.client);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({
      kind: "tool_available",
      toolId,
      title: "Hedge trimmer is free again",
      link: `/tools/${toolId}`,
      readAt: null,
    });
    expect(await carol.client.query(api.notifications.unreadCount, {})).toBe(2);
    expect(await availableFor(bob.client)).toEqual([]);

    const [row] = await availableEvents(t);
    expect(row.loanId).toBe(loanId);
    expect(row.payload).toMatchObject({
      type: "tool.available",
      loanId,
      recipient: { role: "watcher", firstName: "Carol" },
      link: `https://lendloop.test/tools/${toolId}`,
    });
    expect(row.payload).not.toHaveProperty("tool");
    expect(row.payload).not.toHaveProperty("dates");
    expect(row.status).toBe("delivered");
    expect((await carol.client.query(api.tools.get, { toolId })).watching).toBe(false);

    await t.mutation(internal.watches.notifyAvailable, { toolId, freedByLoanId: loanId });
    expect(await availableEvents(t)).toHaveLength(1);
    expect(await availableFor(carol.client)).toHaveLength(1);
  });

  test("an overdue loan being returned notifies watchers", async () => {
    const { t, alice, bob, carol, toolId } = await world();
    const loanId = await book(alice.client, bob.client, toolId, TODAY, "2026-12-16");
    await carol.client.mutation(api.watches.watch, { toolId });
    at("2026-12-19");
    await alice.client.mutation(api.loans.markReturned, { loanId });
    await drainScheduled(t);
    expect(await availableEvents(t)).toHaveLength(1);
  });

  test("cancelling an approved booking notifies, cancelling a request does not", async () => {
    const { t, alice, bob, carol, toolId } = await world();
    await carol.client.mutation(api.watches.watch, { toolId });
    const pending = await bob.client.mutation(api.loans.request, {
      toolId,
      startDate: "2026-12-20",
      endDate: "2026-12-21",
    });
    await bob.client.mutation(api.loans.cancel, { loanId: pending });
    await drainScheduled(t);
    expect(await availableEvents(t)).toHaveLength(0);

    const booked = await book(alice.client, bob.client, toolId, "2026-12-20", "2026-12-21");
    await alice.client.mutation(api.loans.cancel, { loanId: booked });
    await drainScheduled(t);
    expect(await availableEvents(t)).toHaveLength(1);
  });

  test("cancelling a future booking while the tool is out with someone else notifies nobody", async () => {
    const { t, alice, bob, carol, toolId } = await world();
    await book(alice.client, bob.client, toolId, TODAY, "2026-12-16");
    const later = await book(alice.client, carol.client, toolId, "2026-12-20", "2026-12-21");
    const dave = await signIn(t, "Dave");
    await dave.client.mutation(api.watches.watch, { toolId });
    await carol.client.mutation(api.loans.cancel, { loanId: later });
    await drainScheduled(t);
    expect(await availableEvents(t)).toHaveLength(0);
    expect((await dave.client.query(api.tools.get, { toolId })).watching).toBe(true);
  });

  test("watching again after being told re-arms the watch", async () => {
    const { t, alice, bob, carol, toolId } = await world();
    await carol.client.mutation(api.watches.watch, { toolId });
    const first = await book(alice.client, bob.client, toolId, TODAY, TODAY);
    await alice.client.mutation(api.loans.markReturned, { loanId: first });
    await drainScheduled(t);
    await carol.client.mutation(api.watches.watch, { toolId });
    expect((await carol.client.query(api.tools.get, { toolId })).watching).toBe(true);
    const second = await book(alice.client, bob.client, toolId, "2026-12-16", "2026-12-16");
    at("2026-12-16");
    await alice.client.mutation(api.loans.markReturned, { loanId: second });
    await drainScheduled(t);
    expect(await availableEvents(t)).toHaveLength(2);
  });

  test("many watchers are notified in batches", async () => {
    const { t, alice, bob, toolId } = await world();
    const loanId = await book(alice.client, bob.client, toolId, TODAY, TODAY);
    const watchers = 120;
    await t.run(async (ctx) => {
      for (let i = 0; i < watchers; i++) {
        const userId = await ctx.db.insert("users", {
          tokenIdentifier: `w${i}`,
          clerkUserId: `w${i}`,
          firstName: `W${i}`,
          role: "user",
          trustedLender: false,
          createdAt: 0,
          lastSeenAt: 0,
        });
        await ctx.db.insert("toolWatches", { toolId, userId, createdAt: 0 });
      }
    });
    await alice.client.mutation(api.loans.markReturned, { loanId });
    await drainScheduled(t);
    expect(await availableEvents(t)).toHaveLength(watchers);
    const left = await t.run((ctx) =>
      ctx.db
        .query("toolWatches")
        .withIndex("by_tool_notified", (q) => q.eq("toolId", toolId).eq("notifiedAt", undefined))
        .collect(),
    );
    expect(left).toEqual([]);
  });

  test("a removed tool notifies nobody", async () => {
    const { t, alice, bob, carol, toolId } = await world();
    const loanId = await book(alice.client, bob.client, toolId, TODAY, TODAY);
    await carol.client.mutation(api.watches.watch, { toolId });
    await t.run((ctx) => ctx.db.patch(toolId, { listingStatus: "removed" }));
    await t.mutation(internal.watches.notifyAvailable, { toolId, freedByLoanId: loanId });
    expect(await availableEvents(t)).toHaveLength(0);
  });

  test("a watcher's delivery records stay off the freed loan's activity", async () => {
    const { t, fetchMock, alice, bob, carol, toolId } = await world();
    fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
    const loanId = await book(alice.client, bob.client, toolId, TODAY, TODAY);
    await carol.client.mutation(api.watches.watch, { toolId });
    await alice.client.mutation(api.loans.markReturned, { loanId });
    await drainScheduled(t);
    const [row] = await availableEvents(t);
    expect(row.status).toBe("dead");
    const events = await t.run((ctx) => ctx.db.query("automationEvents").collect());
    const watcherEvent = events.find((e) => e.eventId === row.eventId);
    expect(watcherEvent?.kind).toBe("delivery_failure");
    expect(watcherEvent?.loanId).toBeUndefined();
    const activity = await bob.client.query(api.activity.forLoan, { loanId });
    expect(activity.every((a) => a.kind === "delivery_failure")).toBe(true);
    const loanEventIds = (await t.run((ctx) => ctx.db.query("webhookOutbox").collect()))
      .filter((r) => r.eventType !== "tool.available")
      .map((r) => r.eventId);
    const loanFailures = events.filter((e) => e.loanId === loanId);
    expect(loanFailures.every((e) => loanEventIds.includes(e.eventId!))).toBe(true);
  });
});

describe("in-app notifications", () => {
  // The welcome every new user gets is removed first, so only the rows inserted here count.
  async function seed(t: T, userId: Id<"users">, toolId: Id<"tools">, n: number) {
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("notifications").collect()) {
        if (row.userId === userId) await ctx.db.delete(row._id);
      }
      for (let i = 0; i < n; i++) {
        await ctx.db.insert("notifications", {
          userId,
          kind: "tool_available",
          toolId,
          title: `N${i}`,
          body: "b",
          link: `/tools/${toolId}`,
          createdAt: i,
        });
      }
    });
  }

  test("listMine returns the newest 30 and unreadCount is capped", async () => {
    const { t, carol, toolId } = await world();
    await seed(t, carol.id, toolId, 120);
    const list = await carol.client.query(api.notifications.listMine, {});
    expect(list).toHaveLength(30);
    expect(list[0].title).toBe("N119");
    expect(await carol.client.query(api.notifications.unreadCount, {})).toBe(100);
  });

  test("markRead is owner-only and markAllRead clears the badge", async () => {
    const { t, bob, carol, toolId } = await world();
    await seed(t, carol.id, toolId, 3);
    const [first] = await carol.client.query(api.notifications.listMine, {});
    await expectAppError(bob.client.mutation(api.notifications.markRead, { notificationId: first.id }), "NOT_FOUND");
    await carol.client.mutation(api.notifications.markRead, { notificationId: first.id });
    await carol.client.mutation(api.notifications.markRead, { notificationId: first.id });
    expect(await carol.client.query(api.notifications.unreadCount, {})).toBe(2);
    expect((await carol.client.query(api.notifications.listMine, {}))[0].readAt).not.toBeNull();
    expect(await carol.client.mutation(api.notifications.markAllRead, {})).toEqual({ marked: 2, remaining: false });
    expect(await carol.client.query(api.notifications.unreadCount, {})).toBe(0);
  });

  test("notification functions need a signed-in user", async () => {
    const { t } = await world();
    await expectAppError(t.query(api.notifications.listMine, {}), "UNAUTHENTICATED");
    await expectAppError(t.mutation(api.notifications.markAllRead, {}), "UNAUTHENTICATED");
  });
});
