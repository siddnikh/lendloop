// Public entry point for n8n. Only the signed request-events webhook is forwarded;
// the editor, REST API and every other webhook stay unreachable from the internet.
const N8N = process.env.N8N_INTERNAL_URL ?? "http://127.0.0.1:5678";
const PORT = Number(process.env.GATE_PORT ?? 5690);
const ALLOWED_PATH = "/webhook/lendloop/request-events";
const MAX_BODY = 64 * 1024;

Bun.serve({
  hostname: "127.0.0.1",
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname !== ALLOWED_PATH) return new Response("Not found", { status: 404 });
    if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
    const body = await req.arrayBuffer();
    if (body.byteLength > MAX_BODY) return new Response("Payload too large", { status: 413 });
    const headers = new Headers();
    for (const [k, v] of req.headers) {
      if (k === "content-type" || k.startsWith("x-lendloop-")) headers.set(k, v);
    }
    const res = await fetch(N8N + ALLOWED_PATH, { method: "POST", headers, body, redirect: "error" });
    return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "text/plain" } });
  },
});
console.log(`webhook gate on 127.0.0.1:${PORT} -> ${N8N}${ALLOWED_PATH}`);
