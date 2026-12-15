# LendLoop backend: Convex and n8n

This document covers the Convex backend, the Convex and n8n integration, and how to run and test both. The frontend talks to Convex only through `api.*`; its contract is in [`API_CONTRACT.md`](./API_CONTRACT.md). n8n setup, import and credentials are covered step by step in [`../n8n/README.md`](../n8n/README.md).

## 1. Architecture

```
Browser ──Clerk session──▶ Next.js (Vercel) ──Convex client (JWT, aud "convex")──▶ Convex
                                                                                   │
           ┌───────────── signed POST /webhook/lendloop/request-events ◀───────────┤ outbox (retries)
           ▼                                                                       │
          n8n (Docker) ── Discord webhooks (neighbours, ops)                         │
           │                                                                       │
           └── signed GET /n8n/overdue-loans, POST /n8n/reminder-status, ─────────▶ HTTP actions
               POST /n8n/automation-events                                         (*.convex.site)
```

Request notification, end to end:

```
Borrower      Convex mutation (one transaction)            Convex action          n8n                     Discord
   │ loans.request ─▶ check authz + dates + overlap
   │                  insert loan, audit row, outbox row
   │                  schedule outbox.deliver ──────────▶ claim row (pending→delivering)
   │                                                     sign + POST ─────────▶ verify HMAC, ±300 s
   │                                                                           respond 202
   │                                                     markDelivered          dedupe on eventId
   │                                                                           send message ───────────▶ "Hi Alice…"
   │                                                                           signed POST /n8n/automation-events
   │                  upsert automationEvents "notify:<eventId>" ◀─────────────┘
   │ (UI shows "Notification sent just now" from activity.forLoan)
```

Overdue reminders: n8n's schedule runs daily at 09:00 Asia/Kolkata. It calls `GET /n8n/overdue-loans`. For each loan returned, it sends a Discord reminder and posts `reminder-status` back. Convex decides "today" and "overdue" in UTC and hands n8n a `reminderKey` of `<loanId>:<YYYY-MM-DD UTC>`. n8n only echoes this key back, so the two timezones can never disagree about which day a reminder belongs to.

### Files

| Path | Role |
|---|---|
| `convex/convex.config.ts` | Declares the six required env vars. A push fails if any is missing. |
| `convex/auth.config.ts` | Clerk issuer and `applicationID: "convex"` |
| `convex/schema.ts` | Tables and shared validators |
| `convex/lib/functions.ts` | `userQuery`, `userMutation`, `adminQuery` and `adminMutation` builders (convex-helpers custom functions) |
| `convex/lib/auth.ts` | `requireUser`, `requireAdmin`, `requireToolOwner`, `requireLoanParty` |
| `convex/lib/{dates,sanitize,hmac,contracts,audit,automation,views,errors}.ts` | Shared helpers |
| `convex/users.ts`, `tools.ts`, `loans.ts`, `admin.ts`, `activity.ts` | Public API |
| `convex/outbox.ts` | Convex to n8n delivery: enqueue, claim, deliver, retry and sweep |
| `convex/http.ts`, `convex/n8nEndpoints.ts` | n8n to Convex endpoints and the internal mutations behind them |
| `convex/maintenance.ts`, `convex/crons.ts` | Missed-run check, retention, and the outbox sweeper schedule |
| `tests/convex/*.test.ts` | convex-test suites |
| `n8n/` | docker-compose, the exported workflows, the secret check and the n8n README |

## 2. Auth and role-based access

- **Identity.** Clerk issues the token through its Convex integration (`aud: "convex"`). Convex verifies it against `CLERK_JWT_ISSUER_DOMAIN`. The frontend calls `users.ensureCurrent` once per session. That call upserts the `users` row keyed by `tokenIdentifier`. Queries never create rows.
- **Role.** The role is stored in `users.role` and recomputed on every `ensureCurrent`. The rule is `admin` exactly when the token has `emailVerified === true` and its email is in `ADMIN_EMAILS`.
  - Only a verified email counts, so an unverified sign-up using an admin's address gets nothing.
  - `requireAdmin` and `users.me` also re-check the current token's verified email against `ADMIN_EMAILS` on every call, so removing an address (or changing the email in Clerk) revokes admin on that person's next call even if they never call `ensureCurrent` again. The stored role catches up, with an audit row (`user.role_sync`), at their next `ensureCurrent`.
  - No function changes roles. The email is read from the token for this comparison and never stored.
- **Enforcement.** Every public function except `tools.listPublic`, `users.me` and `users.ensureCurrent` is built with one of the four builders.
  - The builders load the user from the database, so the role never comes from the client.
  - An ESLint rule (`no-restricted-imports`, scoped to `convex/**`) bans importing raw `query`, `mutation` or `action` from `_generated/server`. The three exceptions carry an explicit disable comment.
- **Resource checks.**
  - `requireToolOwner`: editing or deleting someone else's listing returns `FORBIDDEN`, and that includes admins.
  - `requireLoanParty`: someone who is not a party to a loan gets `NOT_FOUND`, never `FORBIDDEN`, so loan ids cannot be probed. A party acting outside their role gets `FORBIDDEN`. For example, a borrower cannot approve a request or mark a loan returned, and an owner cannot cancel.
  - Admins can remove any listing, view all loans, mark a lender as Trusted, and see integration health. They have no power over another person's approve, decline, cancel or return.
- **Errors.** Errors are `ConvexError<{ code, message }>`, where `message` is safe to show to the user.

## 3. Data model and the loan state machine

The tables are `users`, `tools`, `loans`, `automationEvents`, `webhookOutbox`, `auditLog` and `integrationState`. See `convex/schema.ts`. The fields and indexes follow `PLAN_BACKEND.md` section 2.

```
requested ──approve (owner)──▶ approved ──markReturned (owner, on/after start)──▶ returned
    │                              └──cancel (borrower, before start)──▶ cancelled
    ├──decline (owner)──▶ declined
    ├──cancel (borrower)──▶ cancelled
    └──listing removed (owner or admin)──▶ cancelled
```

- **One mutation per transition.** Each transition runs in a single mutation that checks the caller, checks the current state, patches the loan, writes an audit row, and inserts the outbox row. A notification therefore exists if and only if the state change committed.
- **Overlap.** The overlap check against approved loans runs at request time and again inside `approve`. Convex mutations are serializable, so two overlapping approvals cannot both commit.
- **Dates** are `YYYY-MM-DD` strings, inclusive, in UTC. The start date is today or later, a loan lasts at most 14 days, and the start date is at most 60 days ahead.
- **Soft delete.** Tools are soft-deleted so loan history stays intact. An owner cannot delete a tool while an approved loan on it is not yet returned. An admin can remove a tool even then. The loan stays, and pending requests are cancelled with a notification to each borrower.

## 4. Integration with n8n

### 4.1 Signing (both directions)

| | |
|---|---|
| Secrets | `CONVEX_TO_N8N_HMAC_SECRET` and `N8N_TO_CONVEX_HMAC_SECRET`. There is one per direction, so a leak of one cannot forge the other direction. |
| Headers | `X-LendLoop-Timestamp: <unix seconds>` and `X-LendLoop-Signature: v1=<hex HMAC-SHA256>` |
| Signed string | `v1.<timestamp>.<METHOD>.<pathname>.<raw body>`, with an empty body for GET. Signing the method and path stops a signature being replayed against another endpoint. |
| Window | ±300 s. Replays inside the window are harmless, because the GET is read-only and every POST is idempotent. |
| Verify | Convex uses Web Crypto `crypto.subtle.verify`, which compares in constant time. n8n uses the Crypto node with a credential plus an XOR comparison in a Code node. In both, the body is parsed only after the signature checks out. |
| Failure | Convex returns `401 {"error":"unauthorized"}` with no reason. The reason is logged (`missing_header`, `malformed`, `stale` or `bad_signature`) without the body or the signature. |
| Guards | A POST needs `Content-Type: application/json` (otherwise 400). The body may be at most 16 KB (otherwise 413). The body must pass a strict zod schema (otherwise 400). `OPTIONS` returns 405. No CORS headers are sent. |

### 4.2 Convex to n8n: the transactional outbox

Convex scheduled actions run at most once and are never retried, so retries come from our own outbox:

1. A loan mutation inserts a `webhookOutbox` row (`pending`) and schedules `outbox.deliver` in the same transaction.
2. `deliver` claims the row (`pending` → `delivering`, `attempts + 1`). A row that is not pending, or whose backoff has not elapsed, is skipped. This makes a duplicate run a no-op.
3. It signs the stored payload and POSTs it with a 10 s timeout. The stored payload is used so every retry sends identical bytes.
4. The response decides what happens next:

   | Response | Result |
   |---|---|
   | 2xx | `delivered` |
   | 400, 401, 403, 404, 410, 413 or 422 | `dead` immediately, because retrying cannot fix a bad signature or a bad URL |
   | Timeout, network error, 408, 429 or 5xx | Retried, up to 6 attempts in total, with backoff of 30 s, 2 min, 10 min, 30 min and 2 h, each ±20% jitter |

5. A `dead` row writes an `automationEvents` row (`delivery_failure`, key `outbox-dead:<eventId>`). It appears in the loan's activity and on the admin health page, where an admin can press Retry (`admin.retryOutbox`).
6. A cron runs `outbox.sweep` every 10 minutes. It recovers rows left in `delivering` for more than 5 minutes by a crashed action, and `pending` rows whose scheduled job never ran.

### 4.3 What crosses the boundary (data minimisation)

**Convex → n8n:** `{ v, eventId, type, occurredAt, loanId, recipient: { role, firstName }, tool: { name }, dates: { start, end }, link }`.

- Nothing else is sent: no email, no Clerk or user ids, no borrower note, no tool description, no decline reason, and no name for the other party.
- Text is sanitised before it leaves: control characters are removed, `@` becomes `＠` so a tool named `@everyone` cannot ping a channel, backticks are dropped, and lengths are capped.
- Tests assert the exact key set.

**n8n → Convex** (`https://<deployment>.convex.site`):

| Endpoint | Request | Response |
|---|---|---|
| `GET /n8n/overdue-loans` | no body | `{ v: 1, reminderDate, loans: [{ loanId, reminderKey, borrowerFirstName, toolName, endDate, daysOverdue, link }] }`, at most 100 loans. A loan already reminded today (a `sent` row for today's key) is left out. Each call also records `lastOverdueFetchAt`. |
| `POST /n8n/reminder-status` | `{ v: 1, reminderKey, loanId, status: "sent" \| "failed", channel: "discord", n8nExecutionId, error? }` | `{ result: "recorded" \| "duplicate" \| "updated" }`. Returns 400 if the `reminderKey` prefix is not the `loanId`, or if the loan is unknown. |
| `POST /n8n/automation-events` | `{ v: 1, idempotencyKey, kind: "notification" \| "workflow_error", status, eventId?, loanId?, channel: "discord" \| "n8n", workflow?, n8nExecutionId, error? }` | Same as above. The key must be `notify:<eventId>` for a notification or `n8n-error:<n8nExecutionId>` for a workflow error, otherwise 400. This means n8n cannot overwrite reminder or outbox records by choosing a key. |

### 4.4 Idempotent write-backs

`automationEvents.idempotencyKey` is unique per logical event: `notify:<eventId>`, `reminder:<loanId>:<date>`, `n8n-error:<executionId>`, `outbox-dead:<eventId>` or `missed-run:<date>`. The upsert works as follows:

| Existing row | Incoming | Result |
|---|---|---|
| none | any | insert, `recorded` |
| `sent` | any | no change, `duplicate`. A late `failed` never overwrites a success. |
| `failed` | `sent` | becomes `sent`, `updated` |
| `failed` | `failed` | `updatedAt` refreshed, `duplicate` |

Convex has no unique indexes. Uniqueness holds anyway because mutations are serializable: a racing duplicate conflicts, Convex retries it, and the retry sees the row. n8n adds a second guard with its own Remove Duplicates on `eventId`.

`error` text is redacted before storage (`https?://…` becomes `[url]`, runs of 24 or more token characters become `[redacted]`, cut to 300 characters) and kept only in the admin-only `detail` field. n8n redacts the same way before sending, so a Discord webhook URL, which contains its token, does not leak through an error message.

### 4.5 Failures never fail silently

| Failure | Where it shows |
|---|---|
| n8n unreachable, or rejects the webhook | Outbox retries, then `dead` and a `delivery_failure` row. Shown on the admin health page and in the loan activity, with a Retry button. |
| Discord or HTTP node fails inside n8n | Node-level retries (3 tries, 5 s apart). After that the execution fails and the Error Handler workflow posts to the ops Discord channel and writes a `workflow_error` row to Convex. |
| Some reminders in a batch fail | Each failure is written back as `failed`. The run continues, then ends with Stop and Error, so the execution is marked failed. |
| n8n down, so the daily schedule never fires | The hourly Convex cron `missedRunCheck` sees `lastOverdueFetchAt` is more than 26 h old and writes a `missed_run` row, at most once per UTC day. |

## 5. Environment variables

The names are listed in `/.env.example` (Next.js and Convex) and `/n8n/.env.example` (the n8n container). Convex variables are set with `bunx convex env set`, never in a file:

| Name | Purpose |
|---|---|
| `CLERK_JWT_ISSUER_DOMAIN` | Clerk Frontend API URL |
| `ADMIN_EMAILS` | Comma-separated admin emails. Only verified emails count. |
| `APP_URL` | Base URL for links in notifications |
| `N8N_REQUEST_WEBHOOK_URL` | The request-notification workflow's webhook URL (`…/webhook/lendloop/request-events`) |
| `CONVEX_TO_N8N_HMAC_SECRET` | Signs outbound webhooks. Must equal the n8n credential `LendLoop HMAC Convex→n8n`. |
| `N8N_TO_CONVEX_HMAC_SECRET` | Verifies n8n's calls. Must equal the n8n credential `LendLoop HMAC n8n→Convex`. |

The typed `env` export from `convex/_generated/server` is `process.env` with types. Tests fill it with `vi.stubEnv`, so the plan's `lib/env.ts` fallback was not needed.

**Decisions for this build:**

- Only one Convex deployment is wired to n8n, with one set of three workflows.
- n8n runs with `GENERIC_TIMEZONE=Asia/Kolkata`, and the reminder fires at 09:00 there. Convex still computes "today" and "overdue" in UTC.
- There are two Discord credentials, `LendLoop Discord neighbours` for notifications and `LendLoop Discord ops` for alerts. Both may point at the same webhook URL if you only want one channel.

## 6. Running locally

There are no cloud accounts yet, so Convex runs as an anonymous local deployment:

```sh
bun install
CONVEX_AGENT_MODE=anonymous bunx convex dev --once   # local backend on 127.0.0.1:3210; writes .env.local and convex/_generated
bunx convex env set ADMIN_EMAILS you@example.com     # repeat for the six variables in section 5 (placeholders are fine locally)
docker compose -f n8n/docker-compose.yml up -d       # n8n on http://127.0.0.1:5678 (see n8n/README.md)
```

A local Convex deployment has no public URL, and n8n's SSRF protection blocks private ranges. The full round trip (Convex ↔ n8n ↔ Discord) therefore needs a cloud Convex dev deployment (`bunx convex dev` after `bunx convex login`) and n8n exposed through Tailscale Funnel. The commands are in `n8n/README.md`. Unit tests do not need any of this.

## 7. Tests

```sh
bun run test        # vitest + convex-test (NOT `bun test`, which is Bun's own runner)
bun run typecheck
bun run lint
bun run check:n8n   # fails if any exported workflow contains a secret
```

| Suite | Covers |
|---|---|
| `users.test.ts` | Admin bootstrap (verified only, case-insensitive), demotion with an audit row, UNAUTHENTICATED paths, and no email stored |
| `tools.test.ts` | The public list returns exactly `{name, category}` and hides tools on loan, owner-only edit and delete (admins included), validation, removal cascades, availability |
| `loans.test.ts` | Non-party gets NOT_FOUND, wrong party gets FORBIDDEN, admin cannot act on loans, date rules, overlap and race, every illegal transition, the outbox payload's exact key set, mention neutralising |
| `admin.test.ts` | FORBIDDEN on every admin function for plain users, admin removal mid-loan, all loans, Trusted Lender, lenders, activity redaction |
| `hmac.test.ts` | A vector computed independently with `openssl dgst -sha256 -hmac`, tampered body, method, path or secret, ±300 s window, malformed headers |
| `http.test.ts` | 401, 400, 413 and 405 paths, replay inside the window (duplicate) and outside it (401), overdue payload, same-day suppression and next-day key, idempotent upserts (`recorded`, `duplicate`, `updated`), key/kind binding, redaction |
| `tests/node/check-no-secrets.test.ts` | The committed workflows pass, and the fixtures with a Discord URL, credential `data`, `pinData`, a hex secret or a real `convexSiteUrl` all fail |
| `outbox.test.ts` | The signed bytes equal the stored payload, 503/503/network/200 ending `delivered` at 4 attempts, 401 going `dead` after 1 attempt with exactly one failure event, the attempt cap, double `deliver` sending once, admin retry, sweeper recovery, missed-run check, retention |

### 7.1 End-to-end check that was run locally

The test used a local anonymous Convex backend, n8n 3.6.4 in Docker, and a mock Discord server on the host. It used throwaway credentials and an SSRF override for the run only; both were removed afterwards and n8n was re-imported clean.

| Scenario | Observed |
|---|---|
| `loans.request` on real Convex | The outbox delivered on attempt 1 and n8n returned 202. The owner got "Hi Alice, a neighbour asked to borrow your *Ladder*…" without the borrower's note, and Convex recorded `notify:<eventId>` as `sent`. |
| Overdue Reminders, first run | The signed GET was accepted, one reminder was sent ("Hi Zoë, *＠everyone Hedge trimmer* was due back…"), and the write-back returned `recorded`. |
| Overdue Reminders, second run the same day | Ended at "Nothing overdue" with no Discord message. |
| Discord returning 500 | 3 tries, then a `failed` reminder written back to Convex, then the execution failed with "1 of 1 reminders failed". |
| Webhook with a wrong secret, or a timestamp 400 s old | 401 `{"error":"unauthorized"}` |
| Notification whose Discord send fails | 3 tries, a `failed` write-back, then the Error Handler alerted ops and recorded `n8n-error:<id>`, with the event id redacted. |

Not run: real Discord, Clerk sign-in, a cloud Convex deployment, and Tailscale Funnel.

## 7a. Differences from PLAN_BACKEND.md

- The docs are in this single file instead of `docs/backend/*`.
- The secret check is `n8n/scripts/check-no-secrets.ts` instead of `scripts/check-n8n-exports.ts`.
- The workflows are flat in `n8n/workflows/`, with no prod and dev copies.
- There is no `.github/` CI yet. Its commands are the four in section 7.
- Tests live in `tests/convex/` rather than next to the code, so `convex dev` never bundles them.
- The missed-run check and retention live in `convex/maintenance.ts`, and `crons.ts` only schedules them.
- `ConvexClientProvider` and `proxy.ts` belong to the frontend track (task B0 in the plan).
- An owner cannot delete a tool while an approved booking exists, even a future one. The owner can cancel a booking that has not started (`loans.cancel`) and then delete the tool.

## 8. Production changes

See `PLAN_BACKEND.md` section 10. The ones that matter most:

- Run n8n on managed infrastructure with Postgres and queue mode, and back up `N8N_ENCRYPTION_KEY`.
- Put the public webhook behind a WAF with rate limits, and keep the editor tailnet-only.
- Rotate the HMAC secrets with a dual-key overlap and a key id in the signature header.
- Add a claim step before sending a reminder, so a manual re-run after a lost write-back cannot double-send.
- Deliver to individual people (email or DM) with consent, instead of to a shared channel.
- Add a Clerk `user.deleted` webhook to anonymise user rows.
- Add per-user rate limits (`@convex-dev/rate-limiter`).
- Use per-neighbourhood timezones.
- Stream Convex logs to Datadog or Axiom, and alert on `dead`, `missed_run` and `workflow_error`.
