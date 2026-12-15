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

1. Open the "Config" node in each of the three workflows and set `convexSiteUrl` to your Convex HTTP Actions URL, for example `https://happy-animal-123.convex.site` (the `.convex.site` host, not `.convex.cloud`). The committed placeholder is `https://YOUR-DEPLOYMENT.convex.site`.
2. Re-link the error workflow. Importing can change workflow ids, so in Request Notification and Overdue Reminders open Settings and set "Error Workflow" to `LendLoop Error Handler`. The export pins it to id `LendLoopErrHandler`.
3. Publish (n8n 3.x's name for "activate") all three workflows with the toggle in the editor, or from the CLI followed by a restart:
   ```
   docker compose exec n8n n8n publish:workflow --id=LendLoopErrHandler
   docker compose exec n8n n8n publish:workflow --id=LendLoopReqNotify1
   docker compose exec n8n n8n publish:workflow --id=LendLoopOverdue01
   docker compose restart n8n
   ```
   The error handler must be published too: n8n refuses to run an unpublished error workflow. `update:workflow --active` is deprecated in 3.x and does not register webhooks.
4. Set Convex env `N8N_REQUEST_WEBHOOK_URL` to `<WEBHOOK_URL>webhook/lendloop/request-events` (locally `http://localhost:5678/webhook/lendloop/request-events`; for a deployed Convex use the public URL below).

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

## Public webhook with Tailscale Funnel (documented only, not run here)

Convex cloud must reach n8n, so only `/webhook` is exposed; the editor stays tailnet-only. On the host:

```
tailscale funnel --bg --https=443 --set-path=/webhook http://127.0.0.1:5678/webhook
tailscale serve  --bg --https=8443 http://127.0.0.1:5678
tailscale funnel status
```

Then in `n8n/.env` set `N8N_PUBLIC_WEBHOOK_BASE=https://<host>.<tailnet>.ts.net/` and `N8N_EDITOR_BASE_URL=https://<host>.<tailnet>.ts.net:8443/`, run `docker compose up -d`, and deactivate and reactivate the workflows so the webhook registers under the new base. Confirm with `tailscale funnel status` that only `/webhook` is public.

## Container hardening

Both containers run as their images' non-root users (`node`, `runner`) with `no-new-privileges`, every Linux capability dropped, and CPU, memory and process limits (n8n 2 CPUs, 2 GB, 512 processes; runners 1 CPU, 1 GB, 256 processes). The runners wait for n8n's health check before starting. Images are pinned by tag and digest. This configuration was brought up under a separate project name: n8n became healthy, both runners registered, and a Code node executed through the external runner.

## Operational notes

- The webhook replies 202 as soon as the signature checks out. A bad or stale signature gets `401 {"error":"unauthorized"}` without raising an error, so forged requests cannot flood the ops channel. Each one is still saved as an execution; look in the editor's execution list for "Respond 401" runs.
- After the 202, the workflow asks Convex (`POST /n8n/notification-check`) whether `notify:<eventId>` is already `sent` and posts only if it is not. There is no local Remove Duplicates node: it recorded the event as seen before the Discord post, so a failed post could never be retried. Convex keeps the truth, and an admin can resend an unconfirmed notification from the Integration health tab.
- If the check itself fails (Convex unreachable), the execution fails, the Error Handler alerts ops, and Convex flags the event as unconfirmed after 15 minutes.
- Channel messages carry only the recipient's first name, a generic sentence and the sign-in link; see `docs/BACKEND.md` section 4.3 for the reasoning.
- Every Discord node sets the "Suppress Embeds" flag, so links never unfurl. The Discord node in n8n 3.6.4 drops any `allowed_mentions` field (verified by running the workflow against a mock), so mention safety rests on Convex turning `@`, `<` and `>` into lookalikes and on templates that contain no mentions.
- In the overdue run, a reminder write-back that fails three times goes to an error output and is counted instead of stopping the loop. The run ends with "x of n reminders failed to send, y could not be recorded in Convex", which triggers the Error Handler.
- Error text sent to Discord or Convex passes through a Code node that replaces URLs with `[url]` and long token-like strings with `[redacted]` (UUID event ids are kept) and cuts to 300 characters.
- The "Canonical" node verifies against the fixed path `/webhook/lendloop/request-events`. The editor's `/webhook-test/` URL, or a proxy that adds a path prefix, therefore fails with 401, which Convex treats as terminal.
- SSRF protection is on, so n8n can only call public hosts (`*.convex.site`, `discord.com`). A local Convex deployment is not reachable.
