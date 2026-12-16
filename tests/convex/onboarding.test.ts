import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { SEED_LOAN_NOTIFICATIONS, SEED_LOANS, SEED_PEOPLE, type SeedPerson } from "../../convex/lib/seedWorld";
import {
  NOW,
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

type Client = Awaited<ReturnType<typeof signIn>>["client"];

const DAY_MS = 86_400_000;

async function notes(client: Client) {
  return (await client.query(api.notifications.listMine, {})).filter((n) => n.kind !== "welcome");
}

const outboxCount = async (t: T) => (await t.run((ctx) => ctx.db.query("webhookOutbox").collect())).length;

async function world() {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const carol = await signIn(t, "Carol");
  const toolId = await createTool(alice.client, { name: "Hedge trimmer" });
  return { t, alice, bob, carol, toolId };
}

describe("loan notifications", () => {
  test("a request tells the lender only", async () => {
    const { alice, bob, carol, toolId } = await world();
    const loanId = await bob.client.mutation(api.loans.request, { toolId, startDate: "2026-12-20", endDate: "2026-12-21" });
    const [n] = await notes(alice.client);
    expect(n).toMatchObject({
      kind: "loan_requested",
      title: "Bob asked to borrow your Hedge trimmer",
      link: `/loans/${loanId}`,
      loanId,
      toolId,
      readAt: null,
    });
    expect(await notes(bob.client)).toEqual([]);
    expect(await notes(carol.client)).toEqual([]);
  });

  test("approve and return tell the borrower, and the return closes the loop", async () => {
    const { alice, bob, toolId } = await world();
    const loanId = await bob.client.mutation(api.loans.request, { toolId, startDate: "2026-12-15", endDate: "2026-12-16" });
    await alice.client.mutation(api.loans.approve, { loanId });
    await alice.client.mutation(api.loans.markReturned, { loanId });
    const kinds = (await notes(bob.client)).map((n) => n.kind);
    expect(kinds).toEqual(["loan_returned", "loan_approved"]);
    expect((await notes(bob.client))[0].title).toBe("Loop closed: the Hedge trimmer is back with Alice");
    expect((await notes(alice.client)).map((n) => n.kind)).toEqual(["loan_requested"]);
  });

  test("a decline reason reaches the borrower and nobody else", async () => {
    const { t, alice, bob, carol, toolId } = await world();
    const loanId = await bob.client.mutation(api.loans.request, { toolId, startDate: "2026-12-20", endDate: "2026-12-21" });
    await alice.client.mutation(api.loans.decline, { loanId, reason: "Lending it to my sister" });
    const [declined] = await notes(bob.client);
    expect(declined.kind).toBe("loan_declined");
    expect(declined.body).toContain("Lending it to my sister");
    expect(JSON.stringify(await alice.client.query(api.notifications.listMine, {}))).not.toContain("sister");
    expect(JSON.stringify(await carol.client.query(api.notifications.listMine, {}))).not.toContain("sister");
    const all = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(all.filter((n) => JSON.stringify(n).includes("sister")).map((n) => n.userId)).toEqual([bob.id]);
    const outbox = await t.run((ctx) => ctx.db.query("webhookOutbox").collect());
    expect(JSON.stringify(outbox)).not.toContain("sister");
  });

  test("a decline without a reason says so kindly", async () => {
    const { alice, bob, toolId } = await world();
    const loanId = await bob.client.mutation(api.loans.request, { toolId, startDate: "2026-12-20", endDate: "2026-12-21" });
    await alice.client.mutation(api.loans.decline, { loanId });
    const [declined] = await notes(bob.client);
    expect(declined.title).toBe("Alice can’t lend the Hedge trimmer this time");
    expect(declined.body).not.toContain("said");
  });

  test("a cancellation tells the other party", async () => {
    const { alice, bob, toolId } = await world();
    const first = await bob.client.mutation(api.loans.request, { toolId, startDate: "2026-12-20", endDate: "2026-12-21" });
    await bob.client.mutation(api.loans.cancel, { loanId: first });
    expect((await notes(alice.client))[0]).toMatchObject({
      kind: "loan_cancelled",
      title: "Bob cancelled the request for your Hedge trimmer",
    });

    const second = await bob.client.mutation(api.loans.request, { toolId, startDate: "2026-12-22", endDate: "2026-12-23" });
    await alice.client.mutation(api.loans.approve, { loanId: second });
    await alice.client.mutation(api.loans.cancel, { loanId: second });
    expect((await notes(bob.client))[0]).toMatchObject({
      kind: "loan_cancelled",
      title: "Alice cancelled your booking for the Hedge trimmer",
      loanId: second,
    });
    expect((await notes(alice.client)).filter((n) => n.kind === "loan_cancelled")).toHaveLength(1);
  });

  test("the outbox still gets exactly one row per transition", async () => {
    const { t, alice, bob, toolId } = await world();
    const loanId = await bob.client.mutation(api.loans.request, { toolId, startDate: "2026-12-15", endDate: "2026-12-16" });
    await alice.client.mutation(api.loans.approve, { loanId });
    await alice.client.mutation(api.loans.markReturned, { loanId });
    expect(await outboxCount(t)).toBe(3);
  });
});

describe("daily loan reminders", () => {
  async function insertLoan(t: T, ids: { toolId: Id<"tools">; ownerId: Id<"users">; borrowerId: Id<"users"> }, startDate: string, endDate: string) {
    return t.run((ctx) =>
      ctx.db.insert("loans", { ...ids, startDate, endDate, status: "approved", requestedAt: 0, decidedAt: 0 }),
    );
  }

  test("starts tomorrow, due tomorrow and overdue, once per loan per day", async () => {
    const { t, alice, bob, carol, toolId } = await world();
    const ids = { toolId, ownerId: alice.id, borrowerId: bob.id };
    await insertLoan(t, ids, "2026-12-16", "2026-12-18");
    await insertLoan(t, ids, "2026-12-10", "2026-12-16");
    const overdue = await insertLoan(t, ids, "2026-12-01", "2026-12-12");
    await insertLoan(t, { ...ids, borrowerId: carol.id }, "2026-12-20", "2026-12-21");
    const before = await outboxCount(t);

    expect(await t.mutation(internal.notifications.sendLoanReminders, {})).toEqual({
      startsTomorrow: 1,
      dueTomorrow: 1,
      overdue: 1,
    });
    expect(await t.mutation(internal.notifications.sendLoanReminders, {})).toEqual({
      startsTomorrow: 0,
      dueTomorrow: 0,
      overdue: 0,
    });
    const bobs = await notes(bob.client);
    expect(bobs.map((n) => n.title).sort()).toEqual([
      "The Hedge trimmer is due back tomorrow",
      "The Hedge trimmer was due back 3 days ago",
      "Your Hedge trimmer booking starts tomorrow",
    ]);
    expect(await notes(carol.client)).toEqual([]);
    expect(await notes(alice.client)).toEqual([]);
    expect(await outboxCount(t)).toBe(before);

    // Next day: only the overdue loan is still due a reminder.
    vi.setSystemTime(new Date(NOW.getTime() + DAY_MS));
    const next = await t.mutation(internal.notifications.sendLoanReminders, {});
    expect(next.overdue).toBe(1);
    const latest = (await notes(bob.client)).find((n) => n.loanId === overdue);
    expect(latest?.title).toBe("The Hedge trimmer was due back 4 days ago");
  });
});

describe("welcome and first steps", () => {
  test("a new user is welcomed once and the tour starts for them", async () => {
    const { t } = setupTest();
    const riya = await signIn(t, "Riya");
    await riya.client.mutation(api.users.ensureCurrent, {});
    const list = await riya.client.query(api.notifications.listMine, {});
    expect(list.filter((n) => n.kind === "welcome")).toHaveLength(1);
    expect(list[0]).toMatchObject({ title: "Welcome to LendLoop, Riya", link: "/tools", toolId: null });
    const status = await riya.client.query(api.users.onboarding, {});
    expect(status).toMatchObject({ doneCount: 0, total: 4, complete: false, autoStartTour: true, checklistDismissed: false });
    expect(status.steps.map((s) => s.key)).toEqual(["list", "borrow", "watch", "tour"]);
  });

  test("accounts from before onboarding get no welcome and no automatic tour", async () => {
    const { t } = setupTest();
    const { client } = await signIn(t, "Old");
    await t.run(async (ctx) => {
      const user = (await ctx.db.query("users").collect())[0];
      await ctx.db.patch(user._id, { welcomedAt: undefined });
      for (const n of await ctx.db.query("notifications").collect()) await ctx.db.delete(n._id);
    });
    await client.mutation(api.users.ensureCurrent, {});
    expect(await client.query(api.notifications.listMine, {})).toEqual([]);
    expect((await client.query(api.users.onboarding, {})).autoStartTour).toBe(false);
  });

  test("progress follows real data, and the name step shows only when the name is missing", async () => {
    const { t } = setupTest();
    const lender = await signIn(t, "Alice");
    const toolId = await createTool(lender.client, { name: "Hedge trimmer" });
    const otherTool = await createTool(lender.client, { name: "Ladder" });
    const nameless = t.withIdentity({
      tokenIdentifier: `${TEST_ENV.CLERK_JWT_ISSUER_DOMAIN}|nameless`,
      subject: "nameless",
      issuer: TEST_ENV.CLERK_JWT_ISSUER_DOMAIN,
      email: "nameless@example.com",
      emailVerified: true,
    });
    await nameless.mutation(api.users.ensureCurrent, {});
    let status = await nameless.query(api.users.onboarding, {});
    expect(status.steps.map((s) => s.key)).toEqual(["name", "list", "borrow", "watch", "tour"]);
    expect((await nameless.query(api.notifications.listMine, {}))[0].title).toBe("Welcome to LendLoop");

    await expectAppError(nameless.mutation(api.users.setFirstName, { firstName: "   " }), "INVALID_INPUT");
    await nameless.mutation(api.users.setFirstName, { firstName: "  Riya " });
    expect((await nameless.query(api.users.me, {}))?.firstName).toBe("Riya");
    await createTool(nameless as Client, { name: "Gazebo" });
    await nameless.mutation(api.loans.request, { toolId, startDate: "2026-12-20", endDate: "2026-12-21" });
    await nameless.mutation(api.watches.watch, { toolId: otherTool });
    status = await nameless.query(api.users.onboarding, {});
    expect(status.steps.map((s) => s.key)).toEqual(["list", "borrow", "watch", "tour"]);
    expect(status).toMatchObject({ doneCount: 3, complete: false, autoStartTour: true });

    await nameless.mutation(api.users.finishTour, { outcome: "skipped" });
    status = await nameless.query(api.users.onboarding, {});
    expect(status).toMatchObject({ autoStartTour: false, complete: false });
    await nameless.mutation(api.users.finishTour, { outcome: "completed" });
    status = await nameless.query(api.users.onboarding, {});
    expect(status).toMatchObject({ doneCount: 4, total: 4, complete: true, tourCompleted: true });

    await nameless.mutation(api.users.setChecklistDismissed, { dismissed: true });
    expect((await nameless.query(api.users.onboarding, {})).checklistDismissed).toBe(true);
    await nameless.mutation(api.users.setChecklistDismissed, { dismissed: false });
    expect((await nameless.query(api.users.onboarding, {})).checklistDismissed).toBe(false);
  });

  test("onboarding functions need a signed-in user", async () => {
    const { t } = setupTest();
    await expectAppError(t.query(api.users.onboarding, {}), "UNAUTHENTICATED");
    await expectAppError(t.mutation(api.users.finishTour, { outcome: "completed" }), "UNAUTHENTICATED");
  });
});

describe("the fresh reviewer account", () => {
  async function freshWorld() {
    const { t } = setupTest();
    const { id: riyaId } = await t.mutation(internal.seed.upsertUser, { clerkUserId: "clerk_riya", firstName: "Riya", fresh: true });
    const riya = t.withIdentity({
      tokenIdentifier: `${TEST_ENV.CLERK_JWT_ISSUER_DOMAIN}|clerk_riya`,
      subject: "clerk_riya",
      issuer: TEST_ENV.CLERK_JWT_ISSUER_DOMAIN,
      givenName: "Riya",
      email: "riya+clerk_test@example.com",
      emailVerified: true,
    });
    const alex = await signIn(t, "Alex");
    return { t, riya, riyaId, alex };
  }

  test("is welcomed at first sign-in even though the seed created the row", async () => {
    const { riya } = await freshWorld();
    await riya.mutation(api.users.ensureCurrent, {});
    await riya.mutation(api.users.ensureCurrent, {});
    const welcomes = (await riya.query(api.notifications.listMine, {})).filter((n) => n.kind === "welcome");
    expect(welcomes).toHaveLength(1);
    expect((await riya.query(api.users.onboarding, {})).autoStartTour).toBe(true);
  });

  test("resetFresh wipes Riya's world, including what others did with it, and nothing else", async () => {
    const { t, riya, riyaId, alex } = await freshWorld();
    await riya.mutation(api.users.ensureCurrent, {});
    const alexTool = await createTool(alex.client, { name: "Circular saw" });
    const riyaTool = await createTool(riya as Client, { name: "Gazebo" });
    const alexLoan = await alex.client.mutation(api.loans.request, { toolId: riyaTool, startDate: "2026-12-20", endDate: "2026-12-21" });
    await riya.mutation(api.loans.decline, { loanId: alexLoan });
    await riya.mutation(api.loans.request, { toolId: alexTool, startDate: "2026-12-20", endDate: "2026-12-21" });
    await riya.mutation(api.watches.watch, { toolId: alexTool });
    await riya.mutation(api.users.finishTour, { outcome: "completed" });
    await riya.mutation(api.users.setChecklistDismissed, { dismissed: true });
    const before = await outboxCount(t);

    const result = await t.mutation(internal.seed.resetFresh, {});
    expect(result).toMatchObject({ reset: true, more: false });

    const state = await t.run(async (ctx) => ({
      tools: await ctx.db.query("tools").collect(),
      loans: await ctx.db.query("loans").collect(),
      watches: await ctx.db.query("toolWatches").collect(),
      notifications: await ctx.db.query("notifications").collect(),
      riya: await ctx.db.get(riyaId),
    }));
    expect(state.tools.map((x) => x._id)).toEqual([alexTool]);
    expect(state.loans).toEqual([]);
    expect(state.watches).toEqual([]);
    expect(state.notifications.filter((n) => n.userId === riyaId)).toEqual([]);
    // Alex keeps his welcome but loses notifications about Riya's listing.
    expect(state.notifications.map((n) => n.kind)).toEqual(["welcome"]);
    expect(state.riya).toMatchObject({ welcomePending: true, firstName: "Riya" });
    expect(state.riya?.tourCompletedAt).toBeUndefined();
    expect(state.riya?.checklistDismissedAt).toBeUndefined();
    expect(await outboxCount(t)).toBe(before);

    await riya.mutation(api.users.ensureCurrent, {});
    expect((await riya.query(api.notifications.listMine, {})).map((n) => n.kind)).toEqual(["welcome"]);
    expect(await riya.query(api.users.onboarding, {})).toMatchObject({ doneCount: 0, autoStartTour: true });
  });

  test("resetFresh refuses any other user", async () => {
    const { t, alex } = await freshWorld();
    await createTool(alex.client);
    await expectAppError(t.mutation(internal.seed.resetFresh, { userId: alex.id }), "FORBIDDEN");
    expect(await t.run((ctx) => ctx.db.query("tools").collect())).toHaveLength(1);
  });

  test("resetFresh does nothing when no fresh account is registered", async () => {
    const { t } = setupTest();
    const alex = await signIn(t, "Alex");
    await createTool(alex.client);
    expect(await t.mutation(internal.seed.resetFresh, {})).toEqual({ reset: false, deleted: 0, more: false });
    await expectAppError(t.mutation(internal.seed.resetFresh, { userId: alex.id }), "FORBIDDEN");
  });

  test("a second user can't be registered as the fresh account", async () => {
    const { t } = await freshWorld();
    await expectAppError(
      t.mutation(internal.seed.upsertUser, { clerkUserId: "clerk_other", firstName: "Other", fresh: true }),
      "CONFLICT",
    );
  });

  test("resetOnboarding replays the welcome and tour for anyone, keeping their data", async () => {
    const { t, alex } = await freshWorld();
    await createTool(alex.client);
    await alex.client.mutation(api.users.finishTour, { outcome: "completed" });
    expect(await t.mutation(internal.seed.resetOnboarding, { userId: alex.id })).toEqual({ removedWelcomes: 1 });
    expect(await alex.client.query(api.notifications.listMine, {})).toEqual([]);
    await alex.client.mutation(api.users.ensureCurrent, {});
    expect((await alex.client.query(api.notifications.listMine, {})).map((n) => n.kind)).toEqual(["welcome"]);
    expect(await alex.client.query(api.users.onboarding, {})).toMatchObject({ autoStartTour: true, tourCompleted: false });
    expect(await t.run((ctx) => ctx.db.query("tools").collect())).toHaveLength(1);
  });
});

describe("seeded notifications and automation history", () => {
  async function seeded() {
    const { t } = setupTest();
    const people = {} as Record<SeedPerson, Id<"users">>;
    for (const person of SEED_PEOPLE) {
      people[person] = (await t.mutation(internal.seed.upsertUser, { clerkUserId: `clerk_${person}`, firstName: person })).id;
    }
    const summary = await t.mutation(internal.seed.run, { people });
    return { t, people, summary };
  }

  test("every seeded loan has delivery history keyed seed:*, and nothing is sent", async () => {
    const { t, summary } = await seeded();
    expect(summary.created.automationEvents).toBeGreaterThanOrEqual(SEED_LOANS.length);
    const events = await t.run((ctx) => ctx.db.query("automationEvents").collect());
    expect(events.every((e) => e.idempotencyKey.startsWith("seed:") && e.status === "sent")).toBe(true);
    expect(new Set(events.map((e) => e.loanId)).size).toBe(SEED_LOANS.length);
    expect(events.filter((e) => e.kind === "reminder").length).toBeGreaterThan(0);
    expect(events.every((e) => e.occurredAt < NOW.getTime())).toBe(true);
    await drainScheduled(t);
    expect(await outboxCount(t)).toBe(0);
  });

  test("a re-run on a deployment seeded earlier follows the loans as they are now", async () => {
    const { t, people } = await seeded();
    // A deployment seeded before the backfill existed: none of the new rows are there yet.
    await t.run(async (ctx) => {
      const fresh = new Set(SEED_LOAN_NOTIFICATIONS.map((n) => `notification:${n.key}`));
      for (const r of await ctx.db.query("seedRecords").collect()) {
        if (r.key.startsWith("automation:") || fresh.has(r.key)) {
          await ctx.db.delete(r._id);
          await ctx.db.delete(r.targetId as Id<"automationEvents">);
        }
      }
    });
    // Days pass and reviewers act.
    vi.setSystemTime(new Date(NOW.getTime() + 5 * DAY_MS));
    await t.mutation(internal.loans.dailyRollover, {});
    const alex = t.withIdentity({
      tokenIdentifier: `${TEST_ENV.CLERK_JWT_ISSUER_DOMAIN}|clerk_alex`,
      subject: "clerk_alex",
      issuer: TEST_ENV.CLERK_JWT_ISSUER_DOMAIN,
      email: "alex@example.com",
      emailVerified: true,
    });
    await alex.mutation(api.users.ensureCurrent, {});
    const incoming = await alex.query(api.loans.listIncoming, {});
    const answered = incoming.find((l) => l.status === "requested")!;
    await alex.mutation(api.loans.approve, { loanId: answered.id });
    const washer = incoming.find((l) => l.status === "approved" && !l.isOverdue && l.tool.name === "Pressure washer")!;
    await alex.mutation(api.loans.markReturned, { loanId: washer.id });
    await drainScheduled(t);
    const outboxBefore = await outboxCount(t);

    await t.mutation(internal.seed.run, { people });
    expect(await outboxCount(t)).toBe(outboxBefore);

    const { events, notes, loanRows } = await t.run(async (ctx) => ({
      events: await ctx.db.query("automationEvents").collect(),
      notes: await ctx.db.query("notifications").collect(),
      loanRows: await ctx.db.query("loans").collect(),
    }));
    const loans = new Map(loanRows.map((l) => [l._id, l]));
    const today = new Date(Date.now()).toISOString().slice(0, 10);
    for (const e of events.filter((x) => x.idempotencyKey.startsWith("seed:"))) {
      const loan = loans.get(e.loanId!)!;
      expect(e.occurredAt).toBeGreaterThan(loan.requestedAt);
      expect(e.occurredAt).toBeLessThanOrEqual(Date.now() + 1000);
      if (e.kind === "reminder") {
        expect(loan.status).toBe("approved");
        expect(loan.endDate < today).toBe(true);
        expect(new Date(e.occurredAt).toISOString().slice(0, 10) > loan.endDate).toBe(true);
      }
      if (e.idempotencyKey.endsWith(":cancelled")) expect(loan.cancelReason).not.toBe("expired");
    }
    // The returned washer gets a "returned" event, and no reminders.
    expect(events.some((e) => e.loanId === washer.id && e.idempotencyKey.endsWith(":returned"))).toBe(true);
    expect(events.some((e) => e.loanId === washer.id && e.kind === "reminder")).toBe(false);
    for (const n of notes.filter((x) => x.kind === "loan_requested" && x.loanId)) {
      if (loans.get(n.loanId!)!.status !== "requested") expect(n.readAt).toBeDefined();
    }
    expect(notes.find((n) => n.kind === "loan_requested" && n.loanId === answered.id)?.readAt).toBeDefined();
  });

  test("seeded loan notifications go to the right people, and some are unread", async () => {
    const { t, people } = await seeded();
    const rows = await t.run((ctx) => ctx.db.query("notifications").collect());
    const loanRows = rows.filter((n) => n.kind !== "tool_available");
    for (const person of ["siddharth", "alex", "jordan"] as const) {
      expect(loanRows.some((n) => n.userId === people[person])).toBe(true);
    }
    expect(loanRows.some((n) => n.readAt === undefined)).toBe(true);
    for (const n of loanRows) {
      const loan = await t.run((ctx) => ctx.db.get(n.loanId!));
      const recipient = n.kind === "loan_requested" ? loan!.ownerId : loan!.borrowerId;
      expect(n.userId).toBe(recipient);
    }
    const declined = loanRows.find((n) => n.kind === "loan_declined")!;
    expect(declined.body).toContain("packed for a family trip");
    expect(rows.filter((n) => n.body.includes("packed for a family trip")).map((n) => n.userId)).toEqual([people.alex]);
    // Seeded rows never get a welcome: those people aren't new.
    expect(rows.some((n) => n.kind === "welcome")).toBe(false);
  });
});
