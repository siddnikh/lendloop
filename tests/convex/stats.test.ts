import { afterEach, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { expectAppError, NOW, setupTest, signIn, teardownTest, type T } from "./setup";

afterEach(teardownTest);

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = NOW.getTime();

type LoanFixture = Partial<Doc<"loans">> & Pick<Doc<"loans">, "status" | "requestedAt" | "startDate" | "endDate">;

async function fixture(t: T, ownerId: Id<"users">, borrowerId: Id<"users">) {
  return t.run(async (ctx) => {
    const tool = (name: string, category: Doc<"tools">["category"], listingStatus: "active" | "removed" = "active") =>
      ctx.db.insert("tools", {
        ownerId,
        name,
        category,
        condition: "good",
        description: "Fixture",
        listingStatus,
        createdAt: now - 30 * DAY,
        updatedAt: now - 30 * DAY,
      });
    const drill = await tool("Cordless drill", "power_tools");
    const saw = await tool("Circular saw", "power_tools");
    const tent = await tool("Tent", "camping");
    const ladder = await tool("Old ladder", "hand_tools", "removed");

    const loan = (toolId: Id<"tools">, f: LoanFixture) =>
      ctx.db.insert("loans", { toolId, ownerId, borrowerId, ...f });
    // Answered in 2h and 4h, returned on the end day: approved, on time.
    await loan(drill, { status: "returned", requestedAt: now - 20 * DAY, decidedAt: now - 20 * DAY + 2 * HOUR, startDate: "2026-11-26", endDate: "2026-11-28", returnedAt: Date.parse("2026-11-28T18:00:00Z") });
    await loan(drill, { status: "returned", requestedAt: now - 10 * DAY, decidedAt: now - 10 * DAY + 4 * HOUR, startDate: "2026-12-06", endDate: "2026-12-07", returnedAt: Date.parse("2026-12-09T09:00:00Z") });
    // Answered in 6h, still out.
    await loan(saw, { status: "approved", requestedAt: now - 3 * DAY, decidedAt: now - 3 * DAY + 6 * HOUR, startDate: "2026-12-13", endDate: "2026-12-18" });
    // Declined after 12h.
    await loan(tent, { status: "declined", requestedAt: now - 2 * DAY, decidedAt: now - 2 * DAY + 12 * HOUR, startDate: "2026-12-20", endDate: "2026-12-21" });
    // Never answered: expired and pending requests don't count towards approval or reply time.
    await loan(tent, { status: "cancelled", cancelReason: "expired", requestedAt: now - 40 * DAY, startDate: "2026-11-10", endDate: "2026-11-11" });
    await loan(saw, { status: "requested", requestedAt: now - HOUR, startDate: "2027-01-10", endDate: "2027-01-11" });
    // A removed tool still counts as borrowed.
    await loan(ladder, { status: "returned", requestedAt: now - 50 * DAY, decidedAt: now - 50 * DAY + 4 * HOUR, startDate: "2026-10-20", endDate: "2026-10-21", returnedAt: Date.parse("2026-10-21T08:00:00Z") });
    // Backdated the way the demo seed does it, so only the effective "member since" counts.
    await ctx.db.patch(ownerId, { memberSince: now - 60 * DAY });
    return { drill, saw, ladder };
  });
}

test("stats are admin-only", async () => {
  const { t } = setupTest();
  const b = await signIn(t, "Bob");
  await expectAppError(b.client.query(api.admin.stats, {}), "FORBIDDEN");
  await expectAppError(t.query(api.admin.stats, {}), "UNAUTHENTICATED");
});

test("stats add up on a small fixture", async () => {
  const { t } = setupTest();
  const a = await signIn(t, "Alice");
  const b = await signIn(t, "Bob");
  const admin = await signIn(t, "Ada", { email: "admin@example.com" });
  const { drill, saw, ladder } = await fixture(t, a.id, b.id);

  const s = await admin.client.query(api.admin.stats, {});

  expect(s.capped).toBe(false);
  expect(s.neighbours).toEqual({ total: 3, newLast7Days: 2 });
  expect(s.listings.total).toBe(3);
  expect(s.listings.byCategory).toEqual([
    { category: "power_tools", count: 2 },
    { category: "camping", count: 1 },
  ]);
  expect(s.requests.last7Days).toBe(3);
  expect(s.requests.last30Days).toBe(5);
  expect(s.requests.weekly).toHaveLength(8);
  expect(s.requests.weekly.at(-1)?.count).toBe(3);
  expect(s.requests.weekly.reduce((n, w) => n + w.count, 0)).toBe(7);
  expect(s.approval).toEqual({ approved: 4, answered: 5 });
  expect(s.replyTime).toEqual({ averageMs: ((2 + 4 + 6 + 12 + 4) / 5) * HOUR, answered: 5 });
  expect(s.returns).toEqual({ onTime: 2, returned: 3 });
  expect(s.mostBorrowed.map((m) => [m.id, m.timesBorrowed, m.removed])).toEqual([
    [drill, 2, false],
    [saw, 1, false],
    [ladder, 1, true],
  ]);
});
