import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { SEED_LOANS, SEED_PEOPLE, SEED_TOOLS, type SeedPerson } from "../../convex/lib/seedWorld";
import { NOW, TEST_ENV, TODAY, drainScheduled, setupTest, signIn, teardownTest, type T } from "./setup";

afterEach(teardownTest);

const ISSUER = TEST_ENV.CLERK_JWT_ISSUER_DOMAIN;

async function seedPeople(t: T) {
  const people = {} as Record<SeedPerson, Id<"users">>;
  for (const person of SEED_PEOPLE) {
    const { id } = await t.mutation(internal.seed.upsertUser, {
      clerkUserId: `clerk_${person}`,
      firstName: person[0].toUpperCase() + person.slice(1),
    });
    people[person] = id;
  }
  return people;
}

async function counts(t: T) {
  return t.run(async (ctx) => ({
    users: (await ctx.db.query("users").collect()).length,
    tools: (await ctx.db.query("tools").collect()).length,
    loans: (await ctx.db.query("loans").collect()).length,
    watches: (await ctx.db.query("toolWatches").collect()).length,
    notifications: (await ctx.db.query("notifications").collect()).length,
    seedRecords: (await ctx.db.query("seedRecords").collect()).length,
    audit: (await ctx.db.query("auditLog").collect()).length,
  }));
}

// Signs in as a seeded person the way the browser would, through ensureCurrent.
function as(t: T, person: SeedPerson, email = `${person}@example.com`) {
  return t.withIdentity({
    tokenIdentifier: `${ISSUER}|clerk_${person}`,
    subject: `clerk_${person}`,
    issuer: ISSUER,
    email,
    emailVerified: true,
  });
}

async function seeded() {
  const { t, fetchMock } = setupTest();
  const people = await seedPeople(t);
  const summary = await t.mutation(internal.seed.run, { people });
  return { t, fetchMock, people, summary };
}

describe("demo seed", () => {
  test("running it twice creates nothing the second time", async () => {
    const { t, people, summary } = await seeded();
    expect(summary.created.tools).toBe(SEED_TOOLS.length);
    expect(summary.created.loans).toBe(SEED_LOANS.length);
    expect(summary.skipped).toEqual([]);
    const first = await counts(t);

    const again = await seedPeople(t);
    expect(again).toEqual(people);
    const second = await t.mutation(internal.seed.run, { people });
    expect(second.created).toEqual({ tools: 0, loans: 0, watches: 0, notifications: 0, automationEvents: 0 });
    expect(await counts(t)).toEqual(first);
  });

  test("a re-run does not reset rows reviewers have changed", async () => {
    const { t, people } = await seeded();
    const alex = as(t, "alex");
    await alex.mutation(api.users.ensureCurrent, {});
    const pending = (await alex.query(api.loans.listIncoming, { status: "requested" }))[0];
    await alex.mutation(api.loans.approve, { loanId: pending.id });
    await t.mutation(internal.seed.run, { people });
    const loan = await t.run((ctx) => ctx.db.get(pending.id));
    expect(loan?.status).toBe("approved");
  });

  test("nothing is sent: no outbox rows and nothing scheduled", async () => {
    const { t, fetchMock } = await seeded();
    const outbox = await t.run((ctx) => ctx.db.query("webhookOutbox").collect());
    const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(outbox).toEqual([]);
    expect(scheduled).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("every seeded row has an audit entry with no actor", async () => {
    const { t } = await seeded();
    const audit = await t.run((ctx) => ctx.db.query("auditLog").collect());
    const records = await t.run((ctx) => ctx.db.query("seedRecords").collect());
    expect(audit.length).toBe(records.length);
    for (const row of audit) {
      expect(row.actorId).toBeNull();
      expect(row.action).toMatch(/^seed\./);
    }
  });

  test("an upserted user is the same row the first real sign-in finds", async () => {
    const { t, people } = await seeded();
    const me = await as(t, "alex").mutation(api.users.ensureCurrent, {});
    expect(me.id).toBe(people.alex);
    const users = await t.run((ctx) => ctx.db.query("users").collect());
    expect(users.length).toBe(SEED_PEOPLE.length);
  });

  test("an existing row is reused and left untouched", async () => {
    const { t } = setupTest();
    const real = await signIn(t, "Sid");
    const before = await t.run((ctx) => ctx.db.get(real.id));
    const { id, created } = await t.mutation(internal.seed.upsertUser, { clerkUserId: "Sid", firstName: "Other" });
    expect(id).toBe(real.id);
    expect(created).toBe(false);
    expect(await t.run((ctx) => ctx.db.get(real.id))).toEqual(before);
  });

  test("a different issuer for an existing Clerk user aborts instead of duplicating", async () => {
    const { t } = setupTest();
    await t.run((ctx) =>
      ctx.db.insert("users", {
        tokenIdentifier: "https://other.clerk.accounts.dev|clerk_sid",
        clerkUserId: "clerk_sid",
        firstName: "Sid",
        role: "user",
        trustedLender: false,
        createdAt: 0,
        lastSeenAt: 0,
      }),
    );
    await expect(
      t.mutation(internal.seed.upsertUser, { clerkUserId: "clerk_sid", firstName: "Sid" }),
    ).rejects.toThrow(/different issuer/);
  });

  test("a listing the owner already has by that name is not duplicated or touched", async () => {
    const { t } = setupTest();
    const people = await seedPeople(t);
    const mine = await t.run((ctx) =>
      ctx.db.insert("tools", {
        ownerId: people.siddharth,
        name: "Cordless Drill",
        category: "power_tools",
        condition: "good",
        description: "My own",
        listingStatus: "active",
        createdAt: 0,
        updatedAt: 0,
      }),
    );
    const before = await t.run((ctx) => ctx.db.get(mine));
    const summary = await t.mutation(internal.seed.run, { people });
    expect(summary.skipped.some((s) => s.startsWith("tool:sid-drill"))).toBe(true);
    expect(summary.skipped.some((s) => s.startsWith("loan:sid-drill-pending"))).toBe(true);
    expect(await t.run((ctx) => ctx.db.get(mine))).toEqual(before);
    const loansOnMine = await t.run((ctx) =>
      ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", mine)).collect(),
    );
    expect(loansOnMine).toEqual([]);
  });
});

describe("what reviewers see", () => {
  test("Siddharth has incoming requests in every state and outgoing ones in four", async () => {
    const { t } = await seeded();
    const sid = as(t, "siddharth");
    await sid.mutation(api.users.ensureCurrent, {});
    const incoming = await sid.query(api.loans.listIncoming, {});
    const statuses = new Set(incoming.map((l) => l.status));
    expect(statuses).toEqual(new Set(["requested", "approved", "returned", "declined"]));
    expect(incoming.some((l) => l.isOverdue)).toBe(true);
    expect(incoming.some((l) => l.status === "approved" && !l.isOverdue && l.startDate <= TODAY)).toBe(true);
    expect(incoming.some((l) => l.status === "approved" && l.startDate > TODAY)).toBe(true);
    expect(incoming.find((l) => l.status === "declined")?.declineReason).toBeTruthy();
    const outgoing = await sid.query(api.loans.listMyRequests, {});
    expect(new Set(outgoing.map((l) => l.status))).toEqual(
      new Set(["requested", "approved", "returned", "cancelled"]),
    );
    expect((await sid.query(api.tools.listMine, {})).length).toBe(5);
  });

  test("Alex can approve, decline and mark returned, and returning a watched tool alerts him", async () => {
    const { t, people } = await seeded();
    const alex = as(t, "alex");
    const jordan = as(t, "jordan", "jordan+clerk_test@example.com");
    await alex.mutation(api.users.ensureCurrent, {});
    await jordan.mutation(api.users.ensureCurrent, {});

    const incoming = await alex.query(api.loans.listIncoming, {});
    const pending = incoming.filter((l) => l.status === "requested");
    expect(pending.length).toBeGreaterThanOrEqual(3);
    expect(pending.every((l) => l.conflict === false)).toBe(true);
    await alex.mutation(api.loans.approve, { loanId: pending[0].id });
    await alex.mutation(api.loans.decline, { loanId: pending[1].id, reason: "Not this time" });

    const overdue = incoming.filter((l) => l.isOverdue);
    expect(overdue.length).toBe(1);
    expect(overdue[0].endDate < TODAY).toBe(true);
    const active = incoming.find((l) => l.status === "approved" && !l.isOverdue && l.startDate <= TODAY)!;
    await alex.mutation(api.loans.markReturned, { loanId: active.id });

    const outgoing = await alex.query(api.loans.listMyRequests, {});
    expect(new Set(outgoing.map((l) => l.status))).toEqual(
      new Set(["requested", "approved", "returned", "declined", "cancelled"]),
    );

    // Two "free again" alerts and three requests waiting in Lending.
    expect(await alex.query(api.notifications.unreadCount, {})).toBe(5);
    const watched = (await alex.query(api.tools.list, {})).filter((c) => c.watching);
    expect(watched.some((c) => c.owner.firstName === "Jordan" && c.availability === "on_loan")).toBe(true);

    const projectorLoan = (await jordan.query(api.loans.listIncoming, { status: "approved" }))[0];
    await jordan.mutation(api.loans.markReturned, { loanId: projectorLoan.id });
    await drainScheduled(t);
    expect(await alex.query(api.notifications.unreadCount, {})).toBe(6);
    const newest = (await alex.query(api.notifications.listMine, {}))[0];
    expect(newest.title).toBe("Projector and screen is free again");
    expect(people.alex).toBeDefined();
  });

  test("Jordan's admin dashboard has overdue loans, stale requests and a removed listing", async () => {
    const { t } = await seeded();
    const { client: admin } = await signIn(t, "Admin", { email: "admin@example.com" });
    const overview = await admin.query(api.admin.overview, {});
    expect(overview.overdue.count).toBe(3);
    expect(overview.staleRequests.count).toBe(3);
    expect(overview.removedListings.count).toBe(1);
    expect(overview.onLoanNow.count).toBeGreaterThanOrEqual(7);
  });

  test("ten days later there is still plenty for reviewers to do", async () => {
    const { t } = await seeded();
    vi.setSystemTime(new Date(NOW.getTime() + 10 * 86_400_000));
    await t.mutation(internal.loans.dailyRollover, {});
    const alex = as(t, "alex");
    await alex.mutation(api.users.ensureCurrent, {});
    const pending = await alex.query(api.loans.listIncoming, { status: "requested" });
    expect(pending.length).toBeGreaterThanOrEqual(2);
    expect(pending.every((l) => l.conflict === false)).toBe(true);
    const { client: admin } = await signIn(t, "Admin", { email: "admin@example.com" });
    const overview = await admin.query(api.admin.overview, {});
    expect(overview.overdue.count).toBeGreaterThanOrEqual(1);
    expect(overview.staleRequests.count).toBeGreaterThanOrEqual(1);
  });

  test("seeded dates obey the loan rules", async () => {
    const { t } = await seeded();
    const loans = await t.run((ctx) => ctx.db.query("loans").collect());
    for (const loan of loans) {
      expect(loan.ownerId).not.toBe(loan.borrowerId);
      expect(loan.endDate >= loan.startDate).toBe(true);
      const days = (Date.parse(loan.endDate) - Date.parse(loan.startDate)) / 86_400_000 + 1;
      expect(days).toBeLessThanOrEqual(14);
      if (loan.status === "requested") expect(loan.startDate >= TODAY).toBe(true);
    }
    const byTool = new Map<string, typeof loans>();
    for (const l of loans.filter((l) => l.status === "approved")) {
      byTool.set(l.toolId, [...(byTool.get(l.toolId) ?? []), l]);
    }
    for (const group of byTool.values()) expect(group.length).toBe(1);
    const expired = await t.mutation(internal.loans.expireRequests, {});
    expect(expired.expired).toBe(0);
  });
});
