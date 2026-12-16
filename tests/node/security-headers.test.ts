import { afterEach, expect, test, vi } from "vitest";

async function loadHeaders(env: Record<string, string | undefined>) {
  vi.resetModules();
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const { default: config } = await import("../../next.config");
  const rules = await config.headers!();
  const all = rules.find((rule) => rule.source === "/:path*");
  expect(all).toBeDefined();
  return new Map(all!.headers.map((h) => [h.key, h.value]));
}

function directive(csp: string, name: string) {
  return csp.split("; ").find((d) => d.startsWith(`${name} `) || d === name);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

test("every route gets the clickjacking, sniffing, referrer, permissions and HSTS headers", async () => {
  const headers = await loadHeaders({});
  expect(headers.get("X-Frame-Options")).toBe("DENY");
  expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  expect(headers.get("Permissions-Policy")).toContain("camera=()");
  expect(headers.get("Permissions-Policy")).toContain("microphone=()");
  expect(headers.get("Permissions-Policy")).toContain("geolocation=()");
  expect(headers.get("Strict-Transport-Security")).toMatch(/^max-age=\d+/);
  const csp = headers.get("Content-Security-Policy")!;
  expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
  expect(directive(csp, "object-src")).toBe("object-src 'none'");
});

test("the CSP names the Clerk Frontend API host encoded in the publishable key", async () => {
  const key = `pk_live_${Buffer.from("clerk.lendloop.example$").toString("base64")}`;
  const csp = (await loadHeaders({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: key })).get("Content-Security-Policy")!;
  expect(directive(csp, "script-src")).toContain("https://clerk.lendloop.example");
  expect(directive(csp, "connect-src")).toContain("https://clerk.lendloop.example");
  expect(csp).not.toContain("*.clerk.accounts.dev");
});

test("without a publishable key the CSP falls back to Clerk development hosts", async () => {
  const csp = (await loadHeaders({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "" })).get("Content-Security-Policy")!;
  expect(directive(csp, "script-src")).toContain("https://*.clerk.accounts.dev");
});

test("the CSP allows the configured Convex deployment over https and wss", async () => {
  const csp = (
    await loadHeaders({ NEXT_PUBLIC_CONVEX_URL: "https://happy-otter-123.convex.cloud" })
  ).get("Content-Security-Policy")!;
  const connect = directive(csp, "connect-src")!;
  expect(connect).toContain("https://happy-otter-123.convex.cloud");
  expect(connect).toContain("wss://happy-otter-123.convex.cloud");
  expect(directive(csp, "upgrade-insecure-requests")).toBeDefined();
});

test("a local http Convex backend is allowed and requests are not upgraded to https", async () => {
  const csp = (await loadHeaders({ NEXT_PUBLIC_CONVEX_URL: "http://127.0.0.1:3210" })).get(
    "Content-Security-Policy",
  )!;
  const connect = directive(csp, "connect-src")!;
  expect(connect).toContain("http://127.0.0.1:3210");
  expect(connect).toContain("ws://127.0.0.1:3210");
  expect(directive(csp, "upgrade-insecure-requests")).toBeUndefined();
});

test("the CSP lets tool photos load from Convex storage but not over websockets", async () => {
  const csp = (
    await loadHeaders({ NEXT_PUBLIC_CONVEX_URL: "https://happy-otter-123.convex.cloud" })
  ).get("Content-Security-Policy")!;
  const img = directive(csp, "img-src")!;
  expect(img).toContain("https://happy-otter-123.convex.cloud");
  expect(img).toContain("https://*.convex.cloud");
  expect(img).not.toContain("wss://");
});

test("images may come from Clerk's image host (profile photos) and nowhere else off-site but Convex", async () => {
  const csp = (
    await loadHeaders({ NEXT_PUBLIC_CONVEX_URL: "https://happy-otter-123.convex.cloud" })
  ).get("Content-Security-Policy")!;
  expect(directive(csp, "img-src")).toBe(
    "img-src 'self' data: blob: https://img.clerk.com https://*.convex.cloud https://happy-otter-123.convex.cloud",
  );
});
