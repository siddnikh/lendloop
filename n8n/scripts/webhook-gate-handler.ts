import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifySignature } from "../../convex/lib/hmac";

export const ALLOWED_PATH = "/webhook/lendloop/request-events";
export const MAX_BODY = 64 * 1024;
// Under Convex's 10 s delivery timeout, so Convex sees the gate's 504 and retries.
export const UPSTREAM_TIMEOUT_MS = 8_000;

export type GateOptions = {
  upstream: string;
  secret: string;
  now?: () => number;
  maxBody?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

const unauthorized = () =>
  new Response('{"error":"unauthorized"}', {
    status: 401,
    headers: { "content-type": "application/json" },
  });

const plain = (status: number, body: string, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers: { "content-type": "text/plain", ...headers } });

async function readCapped(body: ReadableStream<Uint8Array> | null, max: number) {
  if (!body) return new Uint8Array();
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

// The only public entry point to n8n: one path, one method, a bounded body, and only the
// headers the signature check needs. The editor, REST API and other webhooks stay private.
export function createGateHandler(opts: GateOptions) {
  if (!opts.secret) throw new Error("webhook gate: signing secret is not set");
  const target = opts.upstream.replace(/\/+$/, "") + ALLOWED_PATH;
  const maxBody = opts.maxBody ?? MAX_BODY;
  const timeoutMs = opts.timeoutMs ?? UPSTREAM_TIMEOUT_MS;
  const fetchImpl = opts.fetchImpl ?? fetch;

  return async function handle(req: Request): Promise<Response> {
    if (new URL(req.url).pathname !== ALLOWED_PATH) return plain(404, "Not found");
    if (req.method !== "POST") return plain(405, "Method not allowed", { allow: "POST" });
    // Unsigned traffic is dropped here so it never becomes a saved n8n execution.
    const timestampHeader = req.headers.get(TIMESTAMP_HEADER);
    const signatureHeader = req.headers.get(SIGNATURE_HEADER);
    if (!timestampHeader || !signatureHeader) return unauthorized();
    if (Number(req.headers.get("content-length") ?? 0) > maxBody) {
      return plain(413, "Payload too large");
    }
    const body = await readCapped(req.body, maxBody);
    if (!body) return plain(413, "Payload too large");

    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(body);
    } catch {
      return unauthorized();
    }
    // Convex signs the public path, which the tunnel must forward unchanged, so the fixed
    // path is what was signed. n8n checks the signature again behind this.
    const verified = await verifySignature({
      secret: opts.secret,
      method: "POST",
      path: ALLOWED_PATH,
      body: text,
      timestampHeader,
      signatureHeader,
      nowMs: opts.now?.(),
    });
    if (!verified.ok) {
      console.warn("gate.auth", { reason: verified.reason });
      return unauthorized();
    }

    const headers = new Headers();
    for (const [k, v] of req.headers) {
      if (k === "content-type" || k.startsWith("x-lendloop-")) headers.set(k, v);
    }
    let res: Response;
    try {
      res = await fetchImpl(target, {
        method: "POST",
        headers,
        body,
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      return plain(timedOut ? 504 : 502, timedOut ? "Upstream timeout" : "Bad gateway");
    }
    return new Response(res.body, {
      status: res.status,
      headers: { "content-type": res.headers.get("content-type") ?? "text/plain" },
    });
  };
}
