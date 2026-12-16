import { spawnSync } from "node:child_process";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, test, vi } from "vitest";
import { signRequest } from "../../convex/lib/hmac";
import { ALLOWED_PATH, createGateHandler, type GateOptions } from "../../n8n/scripts/webhook-gate-handler";

const GATE = "http://127.0.0.1:5690";
const SECRET = "test only ".repeat(4);
const NOW = Date.UTC(2026, 11, 16, 9, 0, 0);
// Headers for an arbitrary body; the signature is only valid for "{}".
const signed: Record<string, string> = {
  "content-type": "application/json",
  ...(await signRequest({ secret: SECRET, method: "POST", path: ALLOWED_PATH, body: "{}", nowMs: NOW })),
};

async function signedFor(
  body: string,
  opts: { secret?: string; nowMs?: number; path?: string } = {},
): Promise<Record<string, string>> {
  return {
    "content-type": "application/json",
    ...(await signRequest({
      secret: opts.secret ?? SECRET,
      method: "POST",
      path: opts.path ?? ALLOWED_PATH,
      body,
      nowMs: opts.nowMs ?? NOW,
    })),
  };
}

function gateWith(opts: Omit<GateOptions, "secret" | "now"> & Partial<GateOptions>) {
  return createGateHandler({ secret: SECRET, now: () => NOW, ...opts });
}

function stubUpstream(response = () => new Response('{"ok":true}', { status: 202, headers: { "content-type": "application/json" } })) {
  return vi.fn<typeof fetch>(async () => response());
}

function post(body: BodyInit, headers: Record<string, string> = signed, path = ALLOWED_PATH) {
  return new Request(GATE + path, { method: "POST", headers, body });
}

describe("webhook gate", () => {
  test("only the request-events path is served", async () => {
    const fetchImpl = stubUpstream();
    const gate = gateWith({ upstream: "http://n8n", fetchImpl });
    for (const path of ["/", "/rest/workflows", "/webhook/other", "/webhook-test/lendloop/request-events", `${ALLOWED_PATH}/x`]) {
      expect((await gate(post("{}", signed, path))).status).toBe(404);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("anything but POST gets 405", async () => {
    const fetchImpl = stubUpstream();
    const gate = gateWith({ upstream: "http://n8n", fetchImpl });
    for (const method of ["GET", "PUT", "DELETE", "OPTIONS"]) {
      const res = await gate(new Request(GATE + ALLOWED_PATH, { method, headers: signed }));
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("POST");
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("unsigned requests are refused without reaching n8n", async () => {
    const fetchImpl = stubUpstream();
    const gate = gateWith({ upstream: "http://n8n", fetchImpl });
    const res = await gate(post("{}", { "content-type": "application/json" }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("a correctly signed request is forwarded", async () => {
    const fetchImpl = stubUpstream();
    const gate = gateWith({ upstream: "http://n8n", fetchImpl });
    const body = JSON.stringify({ v: 1, recipient: { firstName: "Zoë" } });
    expect((await gate(post(body, await signedFor(body)))).status).toBe(202);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test("bad, stale, malformed or wrongly scoped signatures get 401 without reaching n8n", async () => {
    const fetchImpl = stubUpstream();
    const gate = gateWith({ upstream: "http://n8n", fetchImpl });
    const body = '{"v":1}';
    const good = await signedFor(body);
    const cases: Record<string, string>[] = [
      await signedFor(body, { secret: "other test value ".repeat(3) }),
      await signedFor(body, { nowMs: NOW - 301_000 }),
      await signedFor(body, { nowMs: NOW + 301_000 }),
      await signedFor(body, { path: "/webhook-test/lendloop/request-events" }),
      await signedFor('{"v":2}'),
      { ...good, "X-LendLoop-Signature": "v1=" + "0".repeat(64) },
      { ...good, "X-LendLoop-Signature": "v1=abc" },
      { ...good, "X-LendLoop-Signature": good["X-LendLoop-Signature"].slice(3) },
      { ...good, "X-LendLoop-Timestamp": "not-a-number" },
      { "content-type": "application/json", "X-LendLoop-Signature": good["X-LendLoop-Signature"] },
      { "content-type": "application/json", "X-LendLoop-Timestamp": good["X-LendLoop-Timestamp"] },
    ];
    for (const headers of cases) {
      const res = await gate(post(body, headers));
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "unauthorized" });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("a body that is not valid UTF-8 gets 401 without reaching n8n", async () => {
    const fetchImpl = stubUpstream();
    const gate = gateWith({ upstream: "http://n8n", fetchImpl });
    const res = await gate(post(new Uint8Array([0x7b, 0xff, 0x7d]), signed));
    expect(res.status).toBe(401);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("the handler refuses to exist without a secret", () => {
    expect(() => createGateHandler({ upstream: "http://n8n", secret: "" })).toThrow(/secret/);
  });

  test("the gate process exits instead of starting without a secret", () => {
    const { GATE_HMAC_SECRET: _unset, ...rest } = process.env as Record<string, string | undefined>;
    void _unset;
    const env: NodeJS.ProcessEnv = { ...rest, NODE_ENV: "test", GATE_PORT: "0" };
    for (const secret of [undefined, "too-short"]) {
      const run = spawnSync("bun", ["--no-env-file", "n8n/scripts/webhook-gate.ts"], {
        env: secret ? { ...env, GATE_HMAC_SECRET: secret } : env,
        encoding: "utf8",
        timeout: 10_000,
      });
      expect(run.status).toBe(1);
      expect(run.stderr).toContain("Not starting");
      expect(run.stderr).not.toContain("too-short");
    }
  });

  test("a declared content-length over the limit is refused before reading", async () => {
    const fetchImpl = stubUpstream();
    const gate = gateWith({ upstream: "http://n8n", fetchImpl, maxBody: 10 });
    const req = post("x".repeat(11), { ...signed, "content-length": "11" });
    expect((await gate(req)).status).toBe(413);
    expect(req.bodyUsed).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("a streamed body without a length is cut off at the limit", async () => {
    const fetchImpl = stubUpstream();
    const gate = gateWith({ upstream: "http://n8n", fetchImpl, maxBody: 10 });
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++;
        controller.enqueue(new Uint8Array(6));
      },
    });
    const req = new Request(GATE + ALLOWED_PATH, {
      method: "POST",
      headers: signed,
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect((await gate(req)).status).toBe(413);
    expect(pulled).toBeLessThan(5);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("forwards only content-type and x-lendloop-* headers to the fixed path", async () => {
    const fetchImpl = stubUpstream();
    const gate = gateWith({ upstream: "http://n8n:5678/", fetchImpl });
    const res = await gate(
      post("{}", {
        ...signed,
        authorization: "Bearer x",
        cookie: "n8n-auth=x",
        "x-forwarded-for": "1.2.3.4",
        "x-n8n-api-key": "k",
      }, `${ALLOWED_PATH}?debug=1`),
    );
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`http://n8n:5678${ALLOWED_PATH}`);
    expect([...(init!.headers as Headers).keys()].sort()).toEqual(
      ["content-type", "x-lendloop-signature", "x-lendloop-timestamp"],
    );
    expect(init!.redirect).toBe("error");
    expect(init!.signal).toBeInstanceOf(AbortSignal);
  });

  test("a slow upstream gets 504 and an unreachable one 502", async () => {
    const hang: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason)));
    const slow = gateWith({ upstream: "http://n8n", fetchImpl: hang, timeoutMs: 20 });
    expect((await slow(post("{}"))).status).toBe(504);
    const down = gateWith({
      upstream: "http://n8n",
      fetchImpl: async () => {
        throw new TypeError("fetch failed");
      },
    });
    expect((await down(post("{}"))).status).toBe(502);
  });
});

describe("webhook gate against a real upstream", () => {
  let server: Server | undefined;
  afterEach(() => new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve())));

  test("non-ASCII body bytes reach n8n unchanged and the status passes through", async () => {
    const seen: { path?: string; headers?: IncomingHttpHeaders; body?: Buffer } = {};
    server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        Object.assign(seen, { path: req.url, headers: req.headers, body: Buffer.concat(chunks) });
        res.writeHead(401, { "content-type": "application/json" }).end('{"error":"unauthorized"}');
      });
    });
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const gate = gateWith({ upstream: `http://127.0.0.1:${port}` });

    const body = JSON.stringify({ recipient: { firstName: "Zoë ＠（big） 🔧" } });
    const headers = await signedFor(body);
    const res = await gate(post(body, headers));
    expect(res.status).toBe(401);
    expect(await res.text()).toBe('{"error":"unauthorized"}');
    expect(seen.path).toBe(ALLOWED_PATH);
    expect(seen.body!.equals(Buffer.from(body, "utf8"))).toBe(true);
    expect(seen.headers!["x-lendloop-signature"]).toBe(headers["X-LendLoop-Signature"]);
  });
});
