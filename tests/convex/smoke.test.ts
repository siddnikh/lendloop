import { afterEach, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { createTool, setupTest, signIn, teardownTest } from "./setup";

afterEach(teardownTest);

test("typed env from convex.config.ts is filled by vi.stubEnv", async () => {
  const { t } = setupTest();
  const admin = await signIn(t, "Ada", { email: "admin@example.com" });
  expect(admin.me.role).toBe("admin");
  const alice = await signIn(t, "Alice");
  await createTool(alice.client);
  expect(await t.query(api.tools.listPublic, {})).toEqual([
    { name: "Cordless drill", category: "power_tools", photoUrl: null },
  ]);
});
