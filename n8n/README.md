# LendLoop n8n

Three workflows run the automation side of LendLoop: a webhook that turns loan events from Convex into Discord notifications, a daily overdue reminder, and an error handler. Secrets live only in n8n credentials (encrypted with `N8N_ENCRYPTION_KEY`); the workflow JSON in `workflows/` holds none.

| File | Workflow id | Purpose |
|---|---|---|
| `workflows/request-notification.json` | `LendLoopReqNotify1` | `POST /webhook/lendloop/request-events`: verifies the Convex HMAC, replies 202, asks Convex whether the event was already sent, posts to Discord, records the result in Convex |
| `workflows/overdue-reminders.json` | `LendLoopOverdue01` | Daily 09:00 (`GENERIC_TIMEZONE`, Asia/Kolkata): fetches overdue loans from Convex, sends one Discord reminder each, records status |
| `workflows/error-handler.json` | `LendLoopErrHandler` | Error workflow for the other two: alerts the ops Discord channel and records the failure in Convex |

## Start

```
cd n8n
cp .env.example .env          # then fill N8N_ENCRYPTION_KEY and N8N_RUNNERS_AUTH_TOKEN with: openssl rand -hex 32
docker compose up -d          # n8nio/n8n:3.6.4 + n8nio/runners:3.6.4 (pinned by digest), project name lendloop-n8n
curl http://127.0.0.1:5678/healthz
```

The editor is at http://127.0.0.1:5678 (bound to loopback only). Create the owner account on first visit. Back up `N8N_ENCRYPTION_KEY`: without it stored credentials cannot be decrypted.

## Import

```
docker compose exec n8n n8n import:workflow --separate --input=/workflows
```

Workflows import inactive. `./workflows` is mounted read-only at `/workflows`, so nothing inside the container can rewrite the committed JSON.

## Credentials (create by hand, exact names)

Credentials are never exported or committed. In the n8n UI go to Credentials, create these four, then open each workflow and select them on the listed nodes.

| Credential name | Type | Value | Used by |
|---|---|---|---|
| `LendLoop HMAC Convex→n8n` | Crypto, field "Hmac Secret" | Same value as Convex env `CONVEX_TO_N8N_HMAC_SECRET` | Request Notification: node "Expected HMAC" |
| `LendLoop HMAC n8n→Convex` | Crypto, field "Hmac Secret" | Same value as Convex env `N8N_TO_CONVEX_HMAC_SECRET` | Request Notification: "Sign check", "Sign write-back". Overdue Reminders: "Sign GET", "Sign reminder status". Error Handler: "Sign error event" |
| `LendLoop Discord neighbours` | Discord Webhook | Discord channel webhook URL for notifications | Request Notification: "Notify Discord". Overdue Reminders: "Send reminder" |
| `LendLoop Discord ops` | Discord Webhook | Discord channel webhook URL for alerts (may equal the neighbours URL) | Error Handler: "Alert ops" |

## Configure

1. Open the "Config" node in each of the three workflows and set `convexSiteUrl` to your Convex HTTP Actions URL, for example `https://happy-animal-123.convex.site` (the `.convex.site` host, not `.convex.cloud`). A trailing slash is stripped. The committed placeholder is `https://YOUR-DEPLOYMENT.convex.site`.
2. Re-link the error workflow. Importing can change workflow ids, so in Request Notification and Overdue Reminders open Settings and set "Error Workflow" to `LendLoop Error Handler`. The export pins it to id `LendLoopErrHandler`.
3. Publish (n8n 3.x's name for "activate") all three workflows with the toggle in the editor, or from the CLI followed by a restart:
   ```
   docker compose exec n8n n8n publish:workflow --id=LendLoopErrHandler
   docker compose exec n8n n8n publish:workflow --id=LendLoopReqNotify1
   docker compose exec n8n n8n publish:workflow --id=LendLoopOverdue01
   docker compose restart n8n
   ```
   The error handler must be published too: n8n refuses to run an unpublished error workflow. `update:workflow --active` is deprecated in 3.x and does not register webhooks.
4. Set Convex env `N8N_REQUEST_WEBHOOK_URL` to the request-events webhook: locally `http://localhost:5678/webhook/lendloop/request-events`; for a cloud Convex deployment, the tunnel URL in front of the webhook gate (see "Public webhook through the gate" below).

Signing contract (both directions): headers `X-LendLoop-Timestamp` (unix seconds) and `X-LendLoop-Signature: v1=<hex HMAC-SHA256>` over `v1.<ts>.<METHOD>.<path>.<raw body>`, 300 second window. The HMAC is computed by the built-in Crypto node, and the constant-time comparison is plain JavaScript in a Code node, so no `$env` access or `NODE_FUNCTION_ALLOW_BUILTIN` is needed.

## Testing against a local Convex deployment

A local Convex backend (`bunx convex dev` with no account) serves HTTP actions on `http://127.0.0.1:3211`. From inside the container that is `http://host.docker.internal:3211`, a private address that `N8N_SSRF_PROTECTION_ENABLED=true` blocks. For a local end-to-end run only, start n8n with a throwaway override file that is not committed:

```yaml
# /tmp/n8n-local-override.yml
services:
  n8n:
    environment:
      N8N_SSRF_PROTECTION_ENABLED: "false"
    extra_hosts:
      - "host.docker.internal:host-gateway"
```

```
docker compose -f n8n/docker-compose.yml -f /tmp/n8n-local-override.yml up -d
```

Set `convexSiteUrl` to `http://host.docker.internal:3211` in each Config node. Afterwards, run `up -d` again without the override to turn SSRF protection back on. A cloud Convex deployment (`*.convex.site`) never needs this.

## Export (never decrypted)

The workflows mount is read-only, so export inside the container and copy the files out:

```
docker compose exec n8n sh -c 'rm -rf /tmp/export && n8n export:workflow --all --separate --pretty --output=/tmp/export'
docker compose cp n8n:/tmp/export/. workflows/
bun n8n/scripts/check-no-secrets.ts
```

The export names files by workflow id (`LendLoopReqNotify1.json` and so on); rename them over the committed names.

Never pass `--decrypted` and never export credentials. Exports reference credentials by `{id, name}` only. After exporting, check that the Config nodes still hold the placeholder URL and that no `pinData` was saved; the check script fails otherwise.

## Secret check

`bun n8n/scripts/check-no-secrets.ts [file-or-dir ...]` (default `n8n/workflows`) exits non-zero when a workflow JSON contains a Discord webhook URL, a 32+ char hex or 40+ char base64 string (outside `id`, `versionId`, `webhookId`), a credential object with `data`, a literal value under a key matching `secret|token|password|apikey|hmac`, non-empty `pinData`, or a `convexSiteUrl` other than the placeholder. Samples are in `scripts/fixtures/`.

## Public webhook through the gate

A cloud Convex deployment has to reach the request-notification webhook, and nothing else in n8n should be public. The route is:

```
Convex ──HTTPS──▶ tunnel (cloudflared, ngrok or localhost.run) ──▶ webhook gate, 127.0.0.1:5690 ──▶ n8n, 127.0.0.1:5678
```

The gate (`scripts/webhook-gate.ts`, logic in `scripts/webhook-gate-handler.ts`) is a small Bun server bound to loopback. It:

- serves only `POST /webhook/lendloop/request-events` (any other path is 404, any other method 405), so the editor, the REST API and every other webhook stay unreachable;
- verifies the Convex signature itself (`v1.<ts>.POST./webhook/lendloop/request-events.<raw body>`, 300 second window, constant-time compare, using `convex/lib/hmac.ts`) and answers `401 {"error":"unauthorized"}` without calling n8n when it is missing, stale, malformed or wrong, so forged traffic never becomes a saved execution. n8n still verifies again behind it. Only the reason (`missing_header`, `stale`, ...) is logged, never the secret, signature or body;
- refuses to start (exit 1) when `GATE_HMAC_SECRET` is missing or shorter than 32 characters, so it can never run open;
- refuses bodies over 64 KB with 413, by `Content-Length` before reading and by counting bytes while streaming (Bun's `maxRequestBodySize` is set to the same limit);
- forwards only `Content-Type` and `X-LendLoop-*` headers and the raw body bytes, to the fixed path, with redirects refused;
- gives n8n 8 seconds (under Convex's 10 second delivery timeout) and answers 504 on a timeout or 502 when n8n is unreachable. Convex retries both.

The gate needs the Convex→n8n signing secret. It reads `n8n/.env.gate` (git-ignored), not `n8n/.env`, because docker compose passes all of `n8n/.env` into the n8n container:

```
# from the repo root; copies the value without it landing in shell history
(umask 077; printf 'GATE_HMAC_SECRET=%s\n' "$(bunx convex env get CONVEX_TO_N8N_HMAC_SECRET)" > n8n/.env.gate)
```

When the secret is rotated in Convex and in the n8n credential, change it here too and restart the gate; until then every event gets 401 at the gate, which Convex treats as terminal (retry them from the admin health page afterwards).

Start it next to n8n, then put a tunnel in front of it. Use any one of the three tunnels:

```
bun run gate                                       # bun --env-file=n8n/.env.gate; GATE_PORT (default 5690), N8N_INTERNAL_URL (default http://127.0.0.1:5678)
cloudflared tunnel --url http://127.0.0.1:5690     # prints https://<random>.trycloudflare.com
ngrok http 5690                                    # prints https://<random>.ngrok-free.app
ssh -R 80:127.0.0.1:5690 nokey@localhost.run       # prints https://<random>.lhr.life
```

Then point Convex at it:

```
bunx convex env set N8N_REQUEST_WEBHOOK_URL https://<tunnel-host>/webhook/lendloop/request-events
```

Optionally set `N8N_PUBLIC_WEBHOOK_BASE=https://<tunnel-host>/` in `n8n/.env` so the editor shows the public URL; the workflow does not depend on it.

- The tunnel must forward the path unchanged. Both sides sign the path, so a tunnel or proxy that adds a prefix makes every event fail with 401, which Convex treats as terminal.
- Free tunnel URLs change when the tunnel restarts. Set `N8N_REQUEST_WEBHOOK_URL` again after each restart; events sent in between are retried and then dead-lettered, and can be retried from the admin health page.
- Tailscale Funnel was the original plan, but the tailnet policy does not allow Funnel, so it is not used.
- In production, run n8n on a stable host (see `docs/PRODUCTION.md`) with the same rule at its reverse proxy or WAF: only this path and method are public, with a body limit and rate limits.

What was run: the gate's behaviour is covered by `tests/node/webhook-gate.test.ts` (a correctly signed request is forwarded; a wrong secret, stale or future timestamp, another path or body, malformed signature, missing header or non-UTF-8 body gets 401 without reaching n8n; the process exits without a secret). Earlier, `bun run gate` was started in front of a stub upstream and checked with curl (GET 405; another path 404; a 70 KB body 413, with and without chunked encoding). With signature checking added, `bun run gate` was started again: without `n8n/.env.gate` it exits with an error, and with one it starts and answers a stale signature with 401. A full round trip has since been run for real: a cloud Convex deployment, this gate behind a public tunnel, n8n in Docker and a real Discord channel, with the result recorded back in Convex as "sent". The live demo runs this way.

## Container hardening

Both containers run as their images' non-root users (`node`, `runner`) with `no-new-privileges`, every Linux capability dropped, and CPU, memory and process limits (n8n 2 CPUs, 2 GB, 512 processes; runners 1 CPU, 1 GB, 256 processes). The runners wait for n8n's health check before starting. Images are pinned by tag and digest. This configuration was brought up under a separate project name: n8n became healthy, both runners registered, and a Code node executed through the external runner.

## Operational notes

- The error handler records `n8n-error:<executionId>`. A trigger-level failure has no execution, so it uses `trigger-<epoch ms>` as the id and the trigger's error message, and each occurrence is recorded separately.
- The webhook replies 202 as soon as the signature checks out. A bad or stale signature gets `401 {"error":"unauthorized"}` without raising an error, so forged requests cannot flood the ops channel. Through the gate, such requests never reach n8n; a "Respond 401" run in the editor's execution list therefore means the gate and n8n disagree on the secret, or a request came from inside the Mac.
- The "Verify" node requires `v`, `eventId`, `type`, `loanId`, `recipient.firstName` and `link`. It no longer requires `tool` or `dates`, which Convex stopped sending; older outbox rows that still carry them are accepted too.
- After the 202, the workflow asks Convex (`POST /n8n/notification-check`) whether `notify:<eventId>` is already `sent` and posts only if it is not. There is no local Remove Duplicates node: it recorded the event as seen before the Discord post, so a failed post could never be retried. Convex keeps the truth, and an admin can resend an unconfirmed notification from the Integration health tab.
- If the check itself fails (Convex unreachable), the execution fails, the Error Handler alerts ops, and Convex flags the event as unconfirmed after 15 minutes.
- Channel messages carry only the recipient's first name, a generic sentence and the sign-in link; see `docs/BACKEND.md` section 4.3 for the reasoning.
- Every Discord node sets the "Suppress Embeds" flag, so links never unfurl. The Discord node in n8n 3.6.4 drops any `allowed_mentions` field (verified by running the workflow against a mock), so mention safety rests on Convex turning `@`, `<` and `>` into lookalikes and on templates that contain no mentions.
- In the overdue run, a reminder write-back that fails three times goes to an error output and is counted instead of stopping the loop. The run ends with "x of n reminders failed to send, y could not be recorded in Convex", which triggers the Error Handler.
- Error text sent to Discord or Convex passes through a Code node that replaces URLs with `[url]` and long token-like strings with `[redacted]` (UUID event ids are kept) and cuts to 300 characters.
- The "Canonical" node verifies against the fixed path `/webhook/lendloop/request-events`. The editor's `/webhook-test/` URL, or a proxy that adds a path prefix, therefore fails with 401, which Convex treats as terminal.
- The signature check is covered in `tests/node/n8n-workflows.test.ts`: a payload with non-ASCII text (`Zoë's ＠drill （big） 🔧`) signed by Convex is run through the "Canonical" expression, an HMAC equal to the Crypto node's and the "Verify" code, and a non-ASCII error write-back signed the n8n way is verified by Convex. This models n8n's decoding (UTF-8, the `extractFromFile` default) in-process; it was not repeated against a live container.
- SSRF protection is on, so n8n can only call public hosts (`*.convex.site`, `discord.com`). A local Convex deployment is not reachable.
