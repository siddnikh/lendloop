import { afterEach, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { TODAY, createTool, expectAppError, setupTest, signIn, teardownTest, type T } from "./setup";

afterEach(teardownTest);

type Client = Awaited<ReturnType<typeof signIn>>["client"];

const toolInput = {
  name: "Cordless drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "ok",
};

async function loanOn(client: Client, toolId: Id<"tools">, start: string, end: string) {
  return client.mutation(api.loans.request, { toolId, startDate: start, endDate: end });
}

async function outbox(t: T) {
  return t.run((ctx) => ctx.db.query("webhookOutbox").collect());
}

test("listPublic works signed out and exposes exactly name, category and photo", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  await createTool(alice.client);
  await createTool(alice.client, { name: "Rake", category: "garden" });
  const rows = await t.query(api.tools.listPublic, {});
  expect(rows).toHaveLength(2);
  for (const row of rows) expect(Object.keys(row).sort()).toEqual(["category", "name", "photoUrl"]);
});

test("listPublic filters by category and excludes removed tools", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  await createTool(alice.client);
  const rake = await createTool(alice.client, { name: "Rake", category: "garden" });
  await createTool(alice.client, { name: "Hoe", category: "garden" });
  expect(await t.query(api.tools.listPublic, { category: "garden" })).toHaveLength(2);
  await alice.client.mutation(api.tools.remove, { toolId: rake });
  const garden = await t.query(api.tools.listPublic, { category: "garden" });
  expect(garden).toEqual([{ name: "Hoe", category: "garden", photoUrl: null }]);
  expect(await t.query(api.tools.listPublic, {})).toHaveLength(2);
});

test("listPublic excludes a tool that is on loan today but not one merely booked", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const drill = await createTool(alice.client);
  const rake = await createTool(alice.client, { name: "Rake", category: "garden" });
  const l1 = await loanOn(bob.client, drill, TODAY, "2026-12-16");
  await alice.client.mutation(api.loans.approve, { loanId: l1 });
  const l2 = await loanOn(bob.client, rake, "2026-12-20", "2026-12-21");
  await alice.client.mutation(api.loans.approve, { loanId: l2 });
  expect(await t.query(api.tools.listPublic, {})).toEqual([
    { name: "Rake", category: "garden", photoUrl: null },
  ]);
});

test("availability is available, booked or on_loan", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const drill = await createTool(alice.client);
  const availability = async () =>
    (await bob.client.query(api.tools.get, { toolId: drill })).availability;
  expect(await availability()).toBe("available");
  const future = await loanOn(bob.client, drill, "2026-12-20", "2026-12-21");
  await alice.client.mutation(api.loans.approve, { loanId: future });
  expect(await availability()).toBe("booked");
  const tool2 = await createTool(alice.client, { name: "Saw" });
  const now = await loanOn(bob.client, tool2, TODAY, "2026-12-16");
  await alice.client.mutation(api.loans.approve, { loanId: now });
  expect((await bob.client.query(api.tools.get, { toolId: tool2 })).availability).toBe("on_loan");
});

test("another user cannot update or remove a tool", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const drill = await createTool(alice.client);
  await expectAppError(bob.client.mutation(api.tools.update, { toolId: drill, name: "Hacked" }), "FORBIDDEN");
  await expectAppError(bob.client.mutation(api.tools.remove, { toolId: drill }), "FORBIDDEN");
  const doc = await t.run((ctx) => ctx.db.get(drill));
  expect(doc?.name).toBe("Cordless drill");
  expect(doc?.listingStatus).toBe("active");
});

test("an admin cannot update someone else's tool", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const admin = await signIn(t, "Ada", { email: "admin@example.com" });
  const drill = await createTool(alice.client);
  await expectAppError(admin.client.mutation(api.tools.update, { toolId: drill, name: "Admin edit" }), "FORBIDDEN");
  expect((await t.run((ctx) => ctx.db.get(drill)))?.name).toBe("Cordless drill");
});

test("owner can update their tool", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const drill = await createTool(alice.client);
  await alice.client.mutation(api.tools.update, { toolId: drill, name: "Impact driver", category: "hand_tools" });
  const doc = await t.run((ctx) => ctx.db.get(drill));
  expect(doc).toMatchObject({ name: "Impact driver", category: "hand_tools" });
});

test("name and description length are validated", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  await expectAppError(alice.client.mutation(api.tools.create, { ...toolInput, name: "a" }), "INVALID_INPUT");
  await expectAppError(alice.client.mutation(api.tools.create, { ...toolInput, name: "   a  " }), "INVALID_INPUT");
  await expectAppError(
    alice.client.mutation(api.tools.create, { ...toolInput, name: "x".repeat(61) }),
    "INVALID_INPUT",
  );
  await expectAppError(
    alice.client.mutation(api.tools.create, { ...toolInput, description: "d".repeat(501) }),
    "INVALID_INPUT",
  );
  await alice.client.mutation(api.tools.create, { ...toolInput, name: "x".repeat(60), description: "d".repeat(500) });
  const drill = await createTool(alice.client);
  await expectAppError(alice.client.mutation(api.tools.update, { toolId: drill, name: "z" }), "INVALID_INPUT");
  await expectAppError(
    alice.client.mutation(api.tools.update, { toolId: drill, description: "d".repeat(501) }),
    "INVALID_INPUT",
  );
});

test("control characters are stripped from stored text", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const id = await alice.client.mutation(api.tools.create, {
    ...toolInput,
    name: "Dri\u0000ll\u0007 \u007Fbit",
    description: "hello\u0001 world",
  });
  const doc = await t.run((ctx) => ctx.db.get(id));
  expect(doc?.name).toBe("Drill bit");
  expect(doc?.description).toBe("hello world");
});

test("owner cannot remove a tool with an approved loan", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const drill = await createTool(alice.client);
  const loan = await loanOn(bob.client, drill, "2026-12-20", "2026-12-21");
  await alice.client.mutation(api.loans.approve, { loanId: loan });
  const booked = await expectAppError(alice.client.mutation(api.tools.remove, { toolId: drill }), "CONFLICT");
  expect(booked.message).toContain("Cancel the booking");
  expect((await t.run((ctx) => ctx.db.get(drill)))?.listingStatus).toBe("active");

  const saw = await createTool(alice.client, { name: "Saw" });
  const started = await loanOn(bob.client, saw, TODAY, "2026-12-16");
  await alice.client.mutation(api.loans.approve, { loanId: started });
  const out = await expectAppError(alice.client.mutation(api.tools.remove, { toolId: saw }), "CONFLICT");
  expect(out.message).toBe("This tool is out on loan. Mark it returned first.");
});

test("removing a tool cancels pending requests and notifies borrowers", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const drill = await createTool(alice.client);
  const loan = await loanOn(bob.client, drill, "2026-12-20", "2026-12-21");
  await alice.client.mutation(api.tools.remove, { toolId: drill });
  const doc = await t.run((ctx) => ctx.db.get(loan));
  expect(doc?.status).toBe("cancelled");
  expect(doc?.cancelReason).toBe("listing_removed");
  const rows = (await outbox(t)).filter((r) => r.eventType === "loan.cancelled");
  expect(rows).toHaveLength(1);
  expect(rows[0].payload.recipient.role).toBe("borrower");
  expect(rows[0].loanId).toBe(loan);
});

test("tools.get on a removed tool is NOT_FOUND for strangers", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const carol = await signIn(t, "Carol");
  const drill = await createTool(alice.client);
  await loanOn(bob.client, drill, "2026-12-20", "2026-12-21");
  await alice.client.mutation(api.tools.remove, { toolId: drill });
  await expectAppError(carol.client.query(api.tools.get, { toolId: drill }), "NOT_FOUND");
  expect((await alice.client.query(api.tools.get, { toolId: drill })).removed).toBe(true);
  expect((await bob.client.query(api.tools.get, { toolId: drill })).removed).toBe(true);
});
