/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import schema from "../../convex/schema";

export const modules = import.meta.glob([
  "../../convex/**/*.ts",
  "../../convex/_generated/*.js",
  "!../../convex/**/*.d.ts",
]);

export const NOW = new Date("2026-12-15T10:00:00.000Z");
export const TODAY = "2026-12-15";

export const TEST_ENV = {
  CLERK_JWT_ISSUER_DOMAIN: "https://test.clerk.accounts.dev",
  ADMIN_EMAILS: "admin@example.com, Second.Admin@Example.com",
  APP_URL: "https://lendloop.test/",
  N8N_REQUEST_WEBHOOK_URL: "https://n8n.test/webhook/lendloop/request-events",
  CONVEX_TO_N8N_HMAC_SECRET: "convex-to-n8n-test-secret",
  N8N_TO_CONVEX_HMAC_SECRET: "n8n-to-convex-test-secret",
} as const;

export type FetchMock = ReturnType<typeof vi.fn<typeof fetch>>;

// Every loan mutation schedules an outbound webhook, so tests always run with fake
// timers and a stubbed fetch; nothing may reach the network.
export function setupTest(opts: { now?: Date; fetchImpl?: typeof fetch } = {}) {
  vi.useFakeTimers();
  vi.setSystemTime(opts.now ?? NOW);
  for (const [k, v] of Object.entries(TEST_ENV)) vi.stubEnv(k, v);
  const fetchMock: FetchMock = vi.fn<typeof fetch>(
    opts.fetchImpl ?? (async () => new Response('{"result":"accepted"}', { status: 202 })),
  );
  vi.stubGlobal("fetch", fetchMock);
  const t = convexTest(schema, modules);
  return { t, fetchMock };
}

export function teardownTest() {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
}

export type T = ReturnType<typeof setupTest>["t"];

export async function signIn(
  t: T,
  name: string,
  opts: { email?: string; emailVerified?: boolean } = {},
) {
  const client = t.withIdentity({
    tokenIdentifier: `https://test.clerk.accounts.dev|${name}`,
    subject: name,
    issuer: "https://test.clerk.accounts.dev",
    givenName: name,
    email: opts.email ?? `${name.toLowerCase()}@example.com`,
    emailVerified: opts.emailVerified ?? true,
  });
  const me = await client.mutation(api.users.ensureCurrent, {});
  return { client, id: me.id as Id<"users">, me };
}

export async function createTool(
  client: Awaited<ReturnType<typeof signIn>>["client"],
  overrides: Partial<{ name: string; category: "power_tools" | "garden"; description: string }> = {},
) {
  return client.mutation(api.tools.create, {
    name: overrides.name ?? "Cordless drill",
    category: overrides.category ?? "power_tools",
    condition: "good",
    description: overrides.description ?? "18V with two batteries",
  });
}

export async function drainScheduled(t: T) {
  await t.finishAllScheduledFunctions(vi.runAllTimers);
}

export async function expectAppError(promise: Promise<unknown>, code: string) {
  try {
    await promise;
  } catch (err) {
    const data = (err as { data?: { code?: string } }).data;
    if (data?.code === code) return data as { code: string; message: string };
    throw new Error(`Expected ${code}, got ${JSON.stringify(data) ?? String(err)}`);
  }
  throw new Error(`Expected ${code}, but the call succeeded`);
}
