import { ALLOWED_PATH, MAX_BODY, createGateHandler } from "./webhook-gate-handler";

const upstream = process.env.N8N_INTERNAL_URL ?? "http://127.0.0.1:5678";
const port = Number(process.env.GATE_PORT ?? 5690);

Bun.serve({
  hostname: "127.0.0.1",
  port,
  maxRequestBodySize: MAX_BODY,
  fetch: createGateHandler({ upstream }),
});
console.log(`webhook gate on 127.0.0.1:${port} -> ${upstream}${ALLOWED_PATH}`);
