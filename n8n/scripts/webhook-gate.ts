import { ALLOWED_PATH, MAX_BODY, createGateHandler } from "./webhook-gate-handler";

const upstream = process.env.N8N_INTERNAL_URL ?? "http://127.0.0.1:5678";
const port = Number(process.env.GATE_PORT ?? 5690);
const secret = process.env.GATE_HMAC_SECRET ?? "";

// Fail closed: without the secret the gate cannot tell signed traffic from junk.
if (secret.length < 32) {
  console.error(
    "webhook gate: GATE_HMAC_SECRET is missing or shorter than 32 characters. Set it in n8n/.env.gate (see n8n/README.md). Not starting.",
  );
  process.exit(1);
}

Bun.serve({
  hostname: "127.0.0.1",
  port,
  maxRequestBodySize: MAX_BODY,
  fetch: createGateHandler({ upstream, secret }),
});
console.log(`webhook gate on 127.0.0.1:${port} -> ${upstream}${ALLOWED_PATH} (HMAC verified)`);
