import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { createTool, expectAppError, setupTest, signIn, teardownTest } from "./setup";

afterEach(teardownTest);

test("verified admin email becomes admin", async () => {
  const { t } = setupTest();
  const { me } = await signIn(t, "Ada", { email: "admin@example.com" });
  expect(me.role).toBe("admin");
});

test("unverified admin email stays a plain user", async () => {
  const { t } = setupTest();
  const { me } = await signIn(t, "Ada", { email: "admin@example.com", emailVerified: false });
  expect(me.role).toBe("user");
});

test("ADMIN_EMAILS matching ignores case and whitespace", async () => {
  const { t } = setupTest();
  vi.stubEnv("ADMIN_EMAILS", "  Foo@Bar.com  ,  other@x.io ");
  const a = await signIn(t, "Foo", { email: "FOO@bar.COM" });
  const b = await signIn(t, "Other", { email: "other@x.io" });
  const c = await signIn(t, "Nope", { email: "nope@x.io" });
  expect([a.me.role, b.me.role, c.me.role]).toEqual(["admin", "admin", "user"]);
});

test("a user removed from ADMIN_EMAILS is demoted with a role_sync audit row", async () => {
  const { t } = setupTest();
  const admin = await signIn(t, "Ada", { email: "admin@example.com" });
  vi.stubEnv("ADMIN_EMAILS", "someone-else@example.com");
  const me = await admin.client.mutation(api.users.ensureCurrent, {});
  expect(me.role).toBe("user");
  const rows = await t.run((ctx) => ctx.db.query("auditLog").collect());
  const sync = rows.filter((r) => r.action === "user.role_sync");
  expect(sync).toHaveLength(1);
  expect(sync[0].targetId).toBe(admin.id);
  expect(sync[0].details).toEqual({ from: "admin", to: "user" });
});

test("users.me is null signed out and before ensureCurrent", async () => {
  const { t } = setupTest();
  expect(await t.query(api.users.me, {})).toBeNull();
  const client = t.withIdentity({
    tokenIdentifier: "https://test.clerk.accounts.dev|Newbie",
    subject: "Newbie",
    issuer: "https://test.clerk.accounts.dev",
    givenName: "Newbie",
  });
  expect(await client.query(api.users.me, {})).toBeNull();
  await client.mutation(api.users.ensureCurrent, {});
  expect(await client.query(api.users.me, {})).toMatchObject({ firstName: "Newbie", role: "user" });
});

test("a token without a given name keeps the stored first name", async () => {
  const { t } = setupTest();
  const identity = {
    tokenIdentifier: "https://test.clerk.accounts.dev|Zoe",
    subject: "Zoe",
    issuer: "https://test.clerk.accounts.dev",
  };
  await t.withIdentity({ ...identity, givenName: "Zoë" }).mutation(api.users.ensureCurrent, {});
  const nameless = t.withIdentity(identity);
  expect((await nameless.mutation(api.users.ensureCurrent, {})).firstName).toBe("Zoë");
  expect(await nameless.query(api.users.me, {})).toMatchObject({ firstName: "Zoë" });
  await t.withIdentity({ ...identity, givenName: "Zoe" }).mutation(api.users.ensureCurrent, {});
  expect(await nameless.query(api.users.me, {})).toMatchObject({ firstName: "Zoe" });
});

test("a new user without a given name is called Neighbour", async () => {
  const { t } = setupTest();
  const client = t.withIdentity({
    tokenIdentifier: "https://test.clerk.accounts.dev|Anon",
    subject: "Anon",
    issuer: "https://test.clerk.accounts.dev",
  });
  expect((await client.mutation(api.users.ensureCurrent, {})).firstName).toBe("Neighbour");
});

test("signed-out callers are UNAUTHENTICATED on user functions", async () => {
  const { t } = setupTest();
  await expectAppError(t.query(api.tools.list, {}), "UNAUTHENTICATED");
  await expectAppError(t.query(api.loans.listMyRequests, {}), "UNAUTHENTICATED");
  await expectAppError(
    t.mutation(api.tools.create, {
      name: "Drill",
      category: "power_tools",
      condition: "good",
      description: "",
    }),
    "UNAUTHENTICATED",
  );
  await expectAppError(t.mutation(api.users.ensureCurrent, {}), "UNAUTHENTICATED");
});

test("signed-in identity without ensureCurrent is UNAUTHENTICATED", async () => {
  const { t } = setupTest();
  const client = t.withIdentity({
    tokenIdentifier: "https://test.clerk.accounts.dev|Ghost",
    subject: "Ghost",
    issuer: "https://test.clerk.accounts.dev",
  });
  await expectAppError(client.query(api.tools.list, {}), "UNAUTHENTICATED");
  await expectAppError(client.query(api.loans.listMyRequests, {}), "UNAUTHENTICATED");
  await expectAppError(
    client.mutation(api.tools.create, {
      name: "Drill",
      category: "power_tools",
      condition: "good",
      description: "",
    }),
    "UNAUTHENTICATED",
  );
});

test("the users row stores no email", async () => {
  const { t } = setupTest();
  const { id } = await signIn(t, "Alice", { email: "alice@example.com" });
  const doc = await t.run((ctx) => ctx.db.get(id));
  expect(Object.keys(doc!).sort()).toEqual([
    "_creationTime",
    "_id",
    "clerkUserId",
    "createdAt",
    "firstName",
    "lastSeenAt",
    "role",
    "tokenIdentifier",
    "trustedLender",
    "welcomedAt",
  ]);
  expect(JSON.stringify(doc)).not.toContain("alice@example.com");
});

describe("admin revocation without ensureCurrent", () => {
  async function exAdmin(change: "env" | "email") {
    const { t } = setupTest();
    const owner = await signIn(t, "Alice");
    const borrower = await signIn(t, "Bob");
    const admin = await signIn(t, "Ada", { email: "admin@example.com" });
    const toolId = await createTool(owner.client);
    const loanId = await borrower.client.mutation(api.loans.request, {
      toolId,
      startDate: "2026-12-20",
      endDate: "2026-12-21",
    });
    let client = admin.client;
    if (change === "env") {
      vi.stubEnv("ADMIN_EMAILS", "someone-else@example.com");
    } else {
      client = t.withIdentity({
        tokenIdentifier: "https://test.clerk.accounts.dev|Ada",
        subject: "Ada",
        issuer: "https://test.clerk.accounts.dev",
        givenName: "Ada",
        email: "ada.personal@example.com",
        emailVerified: true,
      });
    }
    return { t, client, admin, owner, toolId, loanId };
  }

  test.each(["env", "email"] as const)("is refused everywhere after a %s change", async (change) => {
    const { t, client, owner, toolId, loanId } = await exAdmin(change);
    expect((await t.run((ctx) => ctx.db.query("users").collect())).find((u) => u.firstName === "Ada")?.role).toBe(
      "admin",
    );
    await expectAppError(client.mutation(api.admin.removeTool, { toolId }), "FORBIDDEN");
    await expectAppError(
      client.mutation(api.admin.setTrustedLender, { userId: owner.id, trusted: true }),
      "FORBIDDEN",
    );
    await expectAppError(
      client.query(api.admin.listAllLoans, { paginationOpts: { numItems: 10, cursor: null } }),
      "FORBIDDEN",
    );
    await expectAppError(
      client.query(api.admin.auditFor, { targetTable: "tools", targetId: toolId }),
      "FORBIDDEN",
    );
    await expectAppError(client.query(api.loans.get, { loanId }), "NOT_FOUND");
    await expectAppError(client.query(api.activity.forLoan, { loanId }), "NOT_FOUND");
    expect((await client.query(api.users.me, {}))?.role).toBe("user");
    expect((await t.run((ctx) => ctx.db.get(toolId)))?.listingStatus).toBe("active");
  });

  test("an address newly added to ADMIN_EMAILS needs ensureCurrent before it counts", async () => {
    const { t } = setupTest();
    const user = await signIn(t, "Zed", { email: "zed@example.com" });
    vi.stubEnv("ADMIN_EMAILS", "zed@example.com");
    expect((await user.client.query(api.users.me, {}))?.role).toBe("user");
    await user.client.mutation(api.users.ensureCurrent, {});
    expect((await user.client.query(api.users.me, {}))?.role).toBe("admin");
  });
});
