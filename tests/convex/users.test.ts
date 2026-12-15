import { afterEach, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { expectAppError, setupTest, signIn, teardownTest } from "./setup";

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
  ]);
  expect(JSON.stringify(doc)).not.toContain("alice@example.com");
});
