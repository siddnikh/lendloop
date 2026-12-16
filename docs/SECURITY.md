# Security and technical details

The reference detail behind the README's security section: architecture, roles and access control, integration security and data exposure. The readable version is [PRIVACY_AND_SECURITY.md](./PRIVACY_AND_SECURITY.md). Back to the [README](../README.md). The backend design, state machine and end-to-end check are in [BACKEND.md](./BACKEND.md).

## Architecture

```mermaid
flowchart LR
  Browser["Browser"] <--> Next["Next.js on Vercel"]
  Browser <--> Clerk["Clerk"]
  Next <--> Clerk
  Next <-->|"Convex client, Clerk JWT"| Convex["Convex"]
  Convex -->|"outbox row, signed webhook (HMAC)"| N8N["n8n (Docker)"]
  N8N -->|"notification"| Discord["Discord"]
  N8N -->|"signed POST /n8n/automation-events"| Convex
  Sched["n8n schedule, daily 09:00"] --> N8N
  N8N -->|"signed GET /n8n/overdue-loans"| Convex
  N8N -->|"reminder"| Discord
  N8N -->|"signed POST /n8n/reminder-status"| Convex
  N8N -.->|"on failure"| Err["n8n error workflow"]
  Err -->|"alert"| Discord
  Err -->|"signed POST workflow_error"| Convex
```

How a request notification flows: a loan mutation checks authorisation, writes the loan, an audit row and a `webhookOutbox` row in one transaction, and schedules `outbox.deliver`. That action signs the stored payload and POSTs it to n8n. n8n verifies the signature, answers 202, posts to Discord and writes the result back to Convex, where it shows up on the loan. A fuller sequence and the state machine are in [`docs/BACKEND.md`](./BACKEND.md).

Overdue reminders: n8n calls the signed `GET /n8n/overdue-loans` at 09:00 (`GENERIC_TIMEZONE`, default Asia/Kolkata), sends one Discord message per loan, and posts `reminder-status` back. Convex decides what "today" and "overdue" mean (UTC) and hands n8n a `reminderKey`, so the two sides cannot disagree about which day a reminder belongs to.

All dates are calendar days in UTC, for everyone. A user in the Americas cannot pick "today" late in their evening, and a user in India can still pick "yesterday" early in their morning. Per-neighbourhood timezones are on the production list.

## Roles and access control

Roles are `admin` and `user`. The role is stored in `users.role` in Convex and checked server-side in every Convex function; the UI hides things but is never the control.

- **Auth builders.** Every public function is built with `userQuery`, `userMutation`, `adminQuery` or `adminMutation` from `convex/lib/functions.ts`. They call `requireUser` or `requireAdmin` (`convex/lib/auth.ts`), which load the user from the database and, for admin, also require the current token's verified email to still be in `ADMIN_EMAILS`. The role never comes from the client. The only plain `query`/`mutation` functions are `tools.listPublic`, `users.me` and `users.ensureCurrent`, each with an explicit lint-disable comment.
- **Lint rule.** An ESLint `no-restricted-imports` rule scoped to `convex/**` forbids importing raw `query`, `mutation` or `action` from `_generated/server`, so a new function cannot skip the auth check by accident.
- **Resource checks.** `requireToolOwner` allows only the owner to edit or delete a listing (admins included; they use `admin.removeTool`). `requireLoanParty` returns NOT_FOUND to anyone who is not the borrower or owner, so loan ids cannot be probed, and FORBIDDEN to a party acting outside their role (a borrower cannot approve; an owner can cancel a future approved booking but not someone else's pending request). Admins can view all loans but have no power over another person's approve, decline, cancel or return.
- **Admin bootstrap.** The first admin comes from the `ADMIN_EMAILS` Convex env var. `users.ensureCurrent` recomputes the role on each sign-in: admin exactly when the token's email is verified and listed. An unverified sign-up with an admin's address gets nothing, removing an address revokes admin on that person's next call, even from an already open tab (the stored role catches up with an audit row at their next visit), and no function or UI path changes roles.
- **Errors** are `ConvexError<{ code, message }>` with codes `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `INVALID_INPUT`, `CONFLICT` and `LIMIT`.
- **Next.js layer.** `proxy.ts` runs Clerk middleware and protects `/tools`, `/listings`, `/requests`, `/incoming`, `/loans` and `/admin`. That is a convenience; Convex enforces access independently.
- **Security headers** (`next.config.ts`): a Content-Security-Policy that allows only the app itself, Clerk's Frontend API and bot protection, and the Convex deployment; `frame-ancestors 'none'` and `X-Frame-Options: DENY` against clickjacking; HSTS, `nosniff`, a strict referrer policy and a Permissions-Policy that turns off camera, microphone and geolocation. The policy is static rather than nonce-based because every page has a prerendered shell, and a prerendered page cannot carry a per-request nonce; that is why `script-src` keeps `'unsafe-inline'`. Next.js's experimental Subresource Integrity is the way to tighten it.

## Integration security and reliability

- **HMAC in both directions**, with a separate secret per direction so one leak cannot forge the other. Headers are `X-LendLoop-Timestamp` (unix seconds) and `X-LendLoop-Signature: v1=<hex HMAC-SHA256>`.
- **What is signed:** `v1.<timestamp>.<METHOD>.<pathname>.<raw body>` (empty body for GET). Including method and path stops a signature being replayed against another endpoint.
- **Replay window:** 300 seconds either side, with no nonce. Every POST is idempotent or read-only, so replaying one changes nothing. The overdue GET is not read-only: a replay inside the window returns the same first names and links again and moves the missed-run heartbeat. That needs a captured request from inside TLS. A plain nonce cache is not enough to close it: n8n's HTTP nodes retry with the same signed headers, so a cache would answer a retry whose first attempt succeeded with 401. It needs a stored response per nonce, which is not built.
- **Verification:** Convex uses Web Crypto `crypto.subtle.verify` (constant time). The webhook gate in front of n8n runs the same check (`convex/lib/hmac.ts`, imported by `n8n/scripts/webhook-gate-handler.ts`) against the fixed path, so a forged or stale request is refused before it can become an n8n execution; the gate will not start without the secret. n8n computes the HMAC in the Crypto node and compares in a Code node, as a second check. Both parse the body only after the signature passes. Failures return `401 {"error":"unauthorized"}` with no reason; the reason (`missing_header`, `malformed`, `stale`, `bad_signature`) is logged without the body or signature.
- **Request guards on Convex endpoints:** JSON content type, 16 KB body limit, strict zod schemas, `OPTIONS` rejected, no CORS headers.
- **Idempotency keys.** Write-backs upsert on `automationEvents.idempotencyKey`: `notify:<eventId>`, `reminder:<loanId>:<date>`, `n8n-error:<executionId>`, `outbox-dead:<eventId>`, `missed-run:<date>`. A `sent` row is never downgraded by a late `failed`; a `failed` row can become `sent`. Kind and key are bound, so n8n cannot overwrite reminder or outbox records by choosing a key. Before posting, n8n asks Convex whether the event was already sent, so replays and resends are posted at most once after a confirmed send.
- **Outbox, retries, dead letter.** Convex scheduled actions are not retried, so delivery uses a transactional outbox. The row is claimed before sending (a duplicate run is a no-op) and the stored payload is re-sent byte for byte. 2xx is delivered; 400, 401, 403, 410, 413 and 422 go dead immediately; timeouts, network errors, 404 (n8n re-publishing a workflow), 408, 429 and 5xx retry up to 6 attempts total with backoff of 30 s, 2 min, 10 min, 30 min and 2 h (with jitter). A dead row creates a `delivery_failure` event shown on the loan and on the admin health page, where an admin can retry one or all. A cron sweeps stuck rows every 10 minutes, and also flags any delivered event that n8n has not confirmed as posted to Discord within 15 minutes, so an admin can resend it.
- **Error workflow.** Discord and HTTP nodes retry 3 times, 5 s apart. If a run still fails, the Error Handler workflow alerts the ops Discord channel and writes a `workflow_error` event to Convex. In the reminder run, each failed reminder is written back as `failed` and the execution then ends in an error so it is visibly failed.
- **Missed runs.** An hourly Convex cron records a `missed_run` event if n8n has not fetched overdue loans in 26 hours. Missed runs and failed deliveries are posted straight from Convex to `OPS_DISCORD_WEBHOOK_URL` when it is set; otherwise they are only recorded on the admin health page.
- **Secrets** live only in Convex env and n8n credentials (encrypted by `N8N_ENCRYPTION_KEY`). Exported workflows reference credentials by id and name only. Run `bun run check:n8n` before committing an export: it fails on Discord webhook URLs, long hex or base64 strings, credential `data`, literal secret-like values, `pinData`, or a `convexSiteUrl` other than the placeholder.
- **Container hardening** (`n8n/docker-compose.yml`): editor bound to 127.0.0.1, SSRF protection on, `$env` access blocked in nodes, external task runners, pinned image versions, execution data pruned after 14 days, diagnostics off.
- **Stored error text** is redacted (URLs become `[url]`, long token-like strings become `[redacted]`, capped at 300 characters) before it is saved, and n8n redacts before sending, because a Discord webhook URL contains its token.

## Data minimisation

| Surface | What it exposes |
|---|---|
| Public page (`api.tools.listPublic`) | Name and category of active tools that are not currently on loan. No owner, description, condition or ids. |
| Signed-in app | Owner and counterpart appear as first name (and Trusted status) only. A loan's note is visible only to its two parties. Descriptions and conditions need sign-in. |
| Convex to n8n webhook | `v`, `eventId`, `type`, `occurredAt`, `loanId`, `recipient { role, firstName }`, `link`. No tool name, no dates, no email, no Clerk or user ids, no note, no tool description, no decline reason, no other party's name. A test asserts the exact key set. Outbox rows written before the tool name and dates were dropped still carry them until retention deletes them, and n8n accepts both shapes. |
| n8n to Convex | Overdue fetch returns `loanId`, `reminderKey`, `borrowerFirstName`, `link`, capped at 100 loans. No tool name, end date or days overdue. |
| User table | Clerk user id, token identifier, first name, role, Trusted flag and timestamps. Emails are read from the token to compute the admin role and are never stored. |
| Text going to Discord | Control characters removed, `@` replaced with a full-width `＠` so a tool named `@everyone` cannot ping a channel, backticks dropped, lengths capped. |
| Retention | Delivered outbox rows are deleted after 30 days, failed ones after 90 days, and automation events after 180 days (a daily cron that catches up in batches). The audit log is kept. |

Reminders go to a shared Discord channel, addressed by first name. Real notifications to individuals would need contact details and consent; see production notes.
