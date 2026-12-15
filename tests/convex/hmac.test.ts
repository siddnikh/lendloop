import { describe, expect, test } from "vitest";
import {
  canonicalString,
  hmacHex,
  signRequest,
  verifySignature,
} from "../../convex/lib/hmac";

const SECRET = "n8n-to-convex-test-secret";
const NOW_MS = Date.UTC(2026, 11, 15, 10);

describe("hmac", () => {
  test("matches a vector computed independently with openssl", async () => {
    const message = canonicalString("1797336000", "post", "/n8n/reminder-status", '{"v":1,"name":"Zoë"}');
    expect(message).toBe('v1.1797336000.POST./n8n/reminder-status.{"v":1,"name":"Zoë"}');
    expect(await hmacHex(SECRET, message)).toBe(
      "d8a029b9a522172adcc289445d50da153915f50a0a7c24ee93188c47b571db7d",
    );
  });

  async function verifyWith(
    headers: Record<string, string>,
    overrides: Partial<Parameters<typeof verifySignature>[0]> = {},
  ) {
    return verifySignature({
      secret: SECRET,
      method: "POST",
      path: "/n8n/reminder-status",
      body: '{"a":1}',
      timestampHeader: headers["X-LendLoop-Timestamp"] ?? null,
      signatureHeader: headers["X-LendLoop-Signature"] ?? null,
      nowMs: NOW_MS,
      ...overrides,
    });
  }

  const sign = (nowMs = NOW_MS, body = '{"a":1}') =>
    signRequest({ secret: SECRET, method: "POST", path: "/n8n/reminder-status", body, nowMs });

  test("accepts a good signature", async () => {
    expect(await verifyWith(await sign())).toEqual({ ok: true });
  });

  test("rejects a changed body, method, path or secret", async () => {
    const headers = await sign();
    expect(await verifyWith(headers, { body: '{"a":2}' })).toEqual({ ok: false, reason: "bad_signature" });
    expect(await verifyWith(headers, { method: "GET" })).toEqual({ ok: false, reason: "bad_signature" });
    expect(await verifyWith(headers, { path: "/n8n/automation-events" })).toEqual({ ok: false, reason: "bad_signature" });
    expect(await verifyWith(headers, { secret: "convex-to-n8n-test-secret" })).toEqual({ ok: false, reason: "bad_signature" });
  });

  test("rejects timestamps more than 300 seconds away in either direction", async () => {
    expect(await verifyWith(await sign(NOW_MS - 300_000))).toEqual({ ok: true });
    expect(await verifyWith(await sign(NOW_MS - 301_000))).toEqual({ ok: false, reason: "stale" });
    expect(await verifyWith(await sign(NOW_MS + 301_000))).toEqual({ ok: false, reason: "stale" });
  });

  test("rejects missing and malformed headers", async () => {
    const headers = await sign();
    expect(await verifyWith({})).toEqual({ ok: false, reason: "missing_header" });
    expect(await verifyWith({ ...headers, "X-LendLoop-Signature": headers["X-LendLoop-Signature"].slice(3) })).toEqual({ ok: false, reason: "malformed" });
    expect(await verifyWith({ ...headers, "X-LendLoop-Signature": "v1=zz" })).toEqual({ ok: false, reason: "malformed" });
    expect(await verifyWith({ ...headers, "X-LendLoop-Timestamp": "12.5" })).toEqual({ ok: false, reason: "malformed" });
  });
});
