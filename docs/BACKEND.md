# LendLoop backend: Convex and n8n

This document covers the Convex backend, the Convex and n8n integration, and how to run and test both. The frontend talks to Convex only through `api.*`; its contract is in [`API_CONTRACT.md`](./API_CONTRACT.md). n8n setup, import and credentials are covered step by step in [`../n8n/README.md`](../n8n/README.md).

## 1. Architecture

```
Browser ──Clerk session──▶ Next.js (Vercel) ──Convex client (JWT, aud "convex")──▶ Convex
                                                                                   │
           ┌───────────── signed POST /webhook/lendloop/request-events ◀───────────┤ outbox (retries)
           ▼  (tunnel → webhook gate on 127.0.0.1:5690)                            │
          n8n (Docker) ── Discord webhooks (neighbours, ops)                         │
           │                                                                       │
           └── signed GET /n8n/overdue-loans, POST /n8n/reminder-status, ─────────▶ HTTP actions
               POST /n8n/notification-check, POST /n8n/automation-events           (*.convex.site)
```

Request notification, end to end:

```
Borrower      Convex mutation (one transaction)            Convex action          n8n                     Discord
   │ loans.request ─▶ check authz + dates + overlap
   │                  insert loan, audit row, outbox row
   │                  schedule outbox.deliver ──────────▶ claim row (pending→delivering)
   │                                                     sign + POST ─────────▶ verify HMAC, ±300 s
   │                                                                           respond 202
   │                                                     markDelivered          signed POST /n8n/notification-check
   │                  "already sent?" (read only) ◀──────────────────────────────┘ skip if yes
   │                                                                           send message ───────────▶ "Hi Alice, a neighbour…"
   │                                                                           signed POST /n8n/automation-events
   │                  upsert automationEvents "notify:<eventId>" ◀─────────────┘
   │                  outbox.sweep: delivered but no "sent" after 15 min → delivery_failure, Resend
   │ (UI shows "Notification sent just now" from activity.forLoan)
```

Overdue reminders: n8n's schedule runs daily at 09:00 Asia/Kolkata. It calls `GET /n8n/overdue-loans`. For each loan returned, it sends a Discord reminder and posts `reminder-status` back. Convex decides "today" and "overdue" in UTC and hands n8n a `reminderKey` of `<loanId>:<YYYY-MM-DD UTC>`. n8n only echoes this key back, so the two timezones can never disagree about which day a reminder belongs to.

### Files

| Path | Role |
|---|---|
| `convex/convex.config.ts` | Declares the six required env vars and the optional `OPS_DISCORD_WEBHOOK_URL`. A push fails if a required one is missing. |
| `convex/auth.config.ts` | Clerk issuer and `applicationID: "convex"` |
| `convex/schema.ts` | Tables and shared validators |
| `convex/lib/functions.ts` | `userQuery`, `userMutation`, `adminQuery` and `adminMutation` builders (convex-helpers custom functions) |
| `convex/lib/auth.ts` | `requireUser`, `requireAdmin`, `requireToolOwner`, `requireLoanParty` |
| `convex/lib/{dates,sanitize,hmac,contracts,audit,automation,views,errors,photos}.ts` | Shared helpers |
| `convex/users.ts`, `tools.ts`, `loans.ts`, `admin.ts`, `activity.ts`, `watches.ts`, `notifications.ts` | Public API |
| `convex/outbox.ts` | Convex to n8n delivery: enqueue, claim, deliver, retry and sweep |
| `convex/http.ts`, `convex/n8nEndpoints.ts` | n8n to Convex endpoints and the internal mutations behind them |
| `convex/maintenance.ts`, `convex/crons.ts` | Missed-run check, retention, the outbox sweeper, daily loan reminders and the nightly reset of the fresh reviewer account |
| `convex/seed.ts`, `convex/lib/seedWorld.ts` | Demo seed (internal only), `resetFresh` and `resetOnboarding`; see `docs/DEMO.md` |
| `tests/convex/*.test.ts` | convex-test suites |
| `n8n/` | docker-compose, the exported workflows, the secret check, the webhook gate (`scripts/webhook-gate.ts`) and the n8n README |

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
  - `requireLoanParty`: someone who is not a party to a loan gets `NOT_FOUND`, never `FORBIDDEN`, so loan ids cannot be probed. A party acting outside their role gets `FORBIDDEN`. For example, a borrower cannot approve a request or mark a loan returned, and an owner cannot cancel a pending request (they decline it instead).
  - Admins can remove any listing, view all loans, mark a lender as Trusted, and see integration health. They have no power over another person's approve, decline, cancel or return. Removing a listing is the one admin action that changes loans: it cancels the tool's pending requests and its approved bookings that have not started.
- **Errors.** Errors are `ConvexError<{ code, message }>`, where `message` is safe to show to the user.

## 3. Data model and the loan state machine

The tables are `users`, `tools`, `loans`, `automationEvents`, `webhookOutbox`, `auditLog`, `clock`, `integrationState`, `photoUploadGrants`, `toolWatches` and `notifications`. `clock` holds one document with today's UTC date, touched by the midnight cron so date-dependent queries re-run. See `convex/schema.ts`.

```
requested ──approve (owner)──▶ approved ──markReturned (owner, on/after start)──▶ returned
    │                              ├──cancel (borrower or owner, before start)──▶ cancelled
    │                              └──listing removed (admin, before start)──▶ cancelled (listing_removed)
    ├──decline (owner)──▶ declined
    ├──cancel (borrower)──▶ cancelled
    ├──start date passed, closed by cron──▶ cancelled (expired)
    └──listing removed (owner or admin)──▶ cancelled (listing_removed)
```

An approved loan that has started cannot be cancelled by anyone; it ends only when the owner marks it returned. An owner cannot remove their own listing while an approved loan on it is not yet returned, so only an admin removal cancels future bookings.

- **One mutation per transition.** Each transition runs in a single mutation that checks the caller, checks the current state, patches the loan, writes an audit row, and inserts the outbox row. A notification therefore exists if and only if the state change committed.
- **Overlap.** The overlap check against approved loans runs at request time and again inside `approve`. Convex mutations are serializable, so two overlapping approvals cannot both commit. An overdue loan that is not returned holds the tool through today, so requests from tomorrow on are accepted. None of them can be approved, though, until the overdue loan is marked returned, because nobody knows when the tool will come back. The owner sees these requests with `conflict: true`.
- **Dates** are `YYYY-MM-DD` strings, inclusive, in UTC. The start date is today or later, a loan lasts at most 14 days, and the start date is at most 60 days ahead.
- **Soft delete.** Tools are soft-deleted so loan history stays intact. An owner cannot delete a tool while an approved loan on it is not yet returned. An admin can remove a tool even then. A loan that has started stays `approved` until it is returned; pending requests and approved bookings that have not started are cancelled (`listing_removed`) with a notification to each borrower.

### 3.1 Tool photos

Photos use Convex file storage. `tools.generatePhotoUploadUrl` hands a signed-in user an upload URL and records a `photoUploadGrants` row; more than 20 in a rolling hour gives `LIMIT`. The daily retention cron deletes grants older than a day. The client posts the file there and passes the returned storage id to `tools.create` or `tools.update` as `photoStorageId`.

- `_storage` does not record who uploaded a file, so "the caller uploaded it" can't be checked directly. What is checked: the `_storage` document exists, its declared content type is JPEG, PNG, WebP, GIF or AVIF (SVG is refused because it can carry script and is served from the deployment's origin), it is at most 5 MB, and no other tool already uses it (`tools.by_photo`). The last check is what stops one owner deleting another's photo by attaching and then replacing it. Storage ids are never sent to clients (only URLs are), so another user's id is not something a caller can learn.
- Replacing or clearing (`null`) a photo deletes the old file in the same mutation. A soft-deleted tool keeps its photo for the loan history.
- Every signed-in tool view carries `photoUrl` (`ctx.storage.getUrl`). `tools.listPublic` does not: the spec limits the signed-out list to name and category. These are bearer URLs: anyone holding one can fetch the image. Revoking one means deleting the file.
- Seeding: `internal.tools.generatePhotoUploadUrlInternal` and `internal.tools.attachPhotoInternal({ toolId, storageId })` (with `bunx convex run`) attach a photo to any tool without a user; the same checks apply and the old file is deleted.
- Known gap: a file uploaded and never attached (an abandoned form, a rejected file) stays in storage. A mutation that rejects a file can't delete it, because the throw rolls the delete back. The fix is a daily cron that deletes `_storage` documents older than a day that no tool references.

### 3.2 Watches and in-app notifications

`toolWatches` holds one row per user and tool (`watches.watch` and `watches.unwatch`, both idempotent; an owner can't watch their own tool; at most 100 active watches per user). `loans.markReturned`, and `loans.cancel` on an approved loan, schedule `internal.watches.notifyAvailable`. It runs as its own mutation so a popular tool can't push the loan transition past Convex's limits. It does nothing if the tool is removed or still out with someone else today (cancelling a future booking during another loan frees nothing). Otherwise it takes up to 50 watches whose `notifiedAt` is unset and, for each in one transaction, sets `notifiedAt`, inserts a `notifications` row (`kind: "tool_available"`) and enqueues a `tool.available` outbox event. It schedules itself again after a full batch. Because the watch is marked in the same transaction that notifies, a re-run or a second trigger reaches only watchers not yet told. Calling `watch` again on a fired watch re-arms it.

`notifications` is per user: `listMine` (newest 30), `unreadCount` (capped at 100), `markRead` (NOT_FOUND for anyone else's) and `markAllRead` (200 per call). Notifications are not yet pruned by the retention cron.

### 3.3 In-app notifications for loan events, and onboarding

Every loan transition inserts one in-app notification in the same transaction as the state change and its outbox row (`notifications.notifyLoanEvent`), so it exists exactly when the transition committed. The outbox payload and n8n are unchanged.

| Transition | Kind | Recipient |
|---|---|---|
| `loans.request` | `loan_requested` | lender |
| `loans.approve` | `loan_approved` | borrower |
| `loans.decline` | `loan_declined` (body quotes the reason, if any) | borrower only, so the reason never reaches anyone else |
| `loans.cancel` | `loan_cancelled` | the other party (lender when the borrower cancels, borrower when the lender cancels a booking) |
| `loans.markReturned` | `loan_returned` ("Loop closed") | borrower |

Expired requests (closed by the midnight cron) and cancellations caused by an admin removing a listing get no in-app notification; the borrower still gets the Discord message for the latter.

The daily cron `loan reminders` (08:00 UTC, `notifications.sendLoanReminders`) adds `loan_starts_tomorrow`, `loan_due_tomorrow` and `loan_overdue` to the borrower. Each carries a `dedupeKey` of `${kind}:${loanId}:${day}` (indexed), so a re-run on the same UTC day sends nothing new; an overdue loan gets one a day until it's returned. It is in-app only: overdue Discord reminders stay with the n8n workflow. It handles 200 per pass and schedules another pass while there are more.

`users.ensureCurrent` sends a `welcome` notification once: to a row it creates, or to an existing row the seed marked `welcomePending`. Rows from before onboarding existed have no `welcomedAt`, so existing accounts never get a welcome or an automatic tour. `users.onboarding` derives the first steps checklist from real rows (a listing, a loan as borrower, a watch, a completed tour, and a first name other than "Neighbour"); `setChecklistDismissed`, `finishTour` and `setFirstName` store the rest on the user row (`checklistDismissedAt`, `tourCompletedAt`, `tourSkippedAt`).

**Fresh reviewer account.** `seed:upsertUser` with `fresh: true` registers one users row under the seed key `fresh-user`. `seed:resetFresh` (daily cron at 03:00 UTC, or by hand) deletes that user's listings together with every loan on them, the watches on them and the notifications anyone received about them, the user's own loans as a borrower (with their notifications and automation events), watches, notifications, upload grants and listing photos, then resets onboarding so the welcome and tour run again. It refuses any other user id with FORBIDDEN and does nothing if no fresh account is registered. It deletes at most 2,000 rows per pass and schedules another pass if there is more. Outbox rows already queued for deleted loans are left alone. `seed:resetOnboarding({ userId })` replays the welcome, tour and checklist for any user without touching their data.

## 4. Integration with n8n

### 4.1 Signing (both directions)

| | |
|---|---|
| Secrets | `CONVEX_TO_N8N_HMAC_SECRET` and `N8N_TO_CONVEX_HMAC_SECRET`. There is one per direction, so a leak of one cannot forge the other direction. |
| Headers | `X-LendLoop-Timestamp: <unix seconds>` and `X-LendLoop-Signature: v1=<hex HMAC-SHA256>` |
| Signed string | `v1.<timestamp>.<METHOD>.<pathname>.<raw body>`, with an empty body for GET. Signing the method and path stops a signature being replayed against another endpoint. The fields have no length prefixes; that is unambiguous only because every signed path is a fixed route without dots. The query string is not signed, so no endpoint reads one. |
| Window | ±300 s, with no nonce. Every POST is idempotent, and `notification-check` only reads, so replaying them changes nothing. The `GET /n8n/overdue-loans` is not read-only: it moves the `lastOverdueFetchAt` heartbeat. A captured GET replayed inside the window would return the same first names and links again and reset the missed-run clock by up to 5 minutes. That needs a captured request from inside TLS, so it is accepted. A nonce cache keyed on the signature would also reject n8n's own retries, which resend the same signed headers, so closing it needs a stored response per nonce. |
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
   | 2xx | `delivered` (n8n accepted it; the Discord post comes later, see step 7) |
   | 400, 401, 403, 410, 413 or 422 | `dead` immediately, because retrying cannot fix a bad signature or a malformed body |
   | Timeout, network error, 404, 408, 429 or 5xx | Retried, up to 6 attempts in total, with backoff of 30 s, 2 min, 10 min, 30 min and 2 h, each ±20% jitter. 404 is retried because n8n answers 404 for a webhook whose workflow is being imported or re-published. |

   The request is sent with `redirect: "error"`, so a redirect can never carry the signed body to another host.

5. A `dead` row writes an `automationEvents` row (`delivery_failure`, key `outbox-dead:<eventId>`). It appears in the loan's activity and on the admin health page, where an admin can press Retry (`admin.retryOutbox`) or "Retry all failed" (`admin.retryAllDead`, up to 100 rows per press). Retrying deletes the `outbox-dead` row, like Resend does for the unconfirmed flag. A retry that delivers therefore leaves no failure behind, and a retry that dies again records a fresh failure and alerts ops again.
6. A cron runs `outbox.sweep` every 10 minutes. It recovers rows left in `delivering` for more than 5 minutes by a crashed action, and `pending` rows whose scheduled job never ran. A stuck row that has already used all 6 attempts goes to `dead` instead of being sent again.
7. **Delivery confirmation.** n8n answers 202 before it posts to Discord, so `delivered` does not mean the person was told. The confirmation is a `sent` write-back for `notify:<eventId>`. The sweeper looks at `delivered` rows from the last 6 hours, and for any row delivered more than 15 minutes ago without that confirmation it writes a `delivery_failure` row with key `outbox-unconfirmed:<eventId>`. A `failed` write-back from n8n (Discord down after n8n's own retries) writes the same row at once. This covers both an n8n crash between the 202 and the write-back, which used to leave no trace, and a Discord outage longer than n8n's retries. The row shows in the loan activity and under "Unconfirmed notifications" on the admin health page with a Resend button. `admin.retryOutbox` accepts a `delivered` row only while it carries this flag, so an admin cannot re-post an arbitrary notification. Resending clears the flag, and if the resend is not confirmed either, the sweeper flags it again. A late `sent` write-back deletes the flag, so neither the health page nor the loan activity keeps saying the notification failed. The reverse does not flag: a `failed` write-back that arrives after the notification was confirmed `sent` (a second execution of the same event, see 4.4) changes nothing. "Retry all failed" leaves unconfirmed rows out on purpose: if only the write-back was lost, a resend posts twice, so it is a per-row decision.

### 4.3 What crosses the boundary (data minimisation)

**Convex → n8n:** `{ v, eventId, type, occurredAt, loanId, recipient: { role, firstName }, link }`. The tool name and dates used to be sent too, though no Discord message used them. They were dropped without bumping `v`: the schema keeps both as optional so older outbox rows still validate, and n8n's "Verify" node accepts payloads with or without them.

`tool.available` uses the same v1 shape, so nothing in the pre-send check or the write-back changes:

- `loanId` is the loan whose return or cancellation freed the tool. The pre-send check and the `notify:` write-back are keyed on it. The delivery records for this event (`notify:`, `outbox-unconfirmed:`, `outbox-dead:`) are stored without a `loanId`, so the freed loan's owner and borrower never see a watcher's notification or its failure in their activity. Admins still see the row, with that loan id, on the health page.
- `recipient.role` is `"watcher"`.
- `link` is `<APP_URL>/tools/<toolId>`.

- Nothing else is sent: no email, no Clerk or user ids, no borrower note, no tool description, no decline reason, and no name for the other party.
- Text is sanitised before it leaves (`sanitizeOutbound`): control characters are removed, backticks are dropped, lengths are capped, `://` becomes `:／／` so no scheme forms a clickable link, and `@ < > [ ] ( ) * _ ~ | # \` become inert lookalikes (`＠ ‹ › ［ ］ （ ） ＊ ＿ ～ ｜ ＃ ＼`). That rules out pings (`@everyone`), channel and role mentions (`<#id>`, `<@&id>`), masked links (`[text](url)`) and markdown. Bare domains without a scheme are left alone because Discord does not link them.
- Tests assert the exact key set.

**What reaches the Discord channel.** The neighbours channel is shared, so the message carries only what the recipient needs to know that something is waiting: their first name, one generic sentence, and the loan link. `loan.requested` reads "Hi Alice, a neighbour would like to borrow something from you. Have a look on LendLoop: <link>". Every other event reads "Hi Alice, there’s news on one of your LendLoop loans. Have a look: <link>", and the overdue reminder reads exactly the same ("Hi Bob, there’s news on one of your LendLoop loans. Have a look: <link>"), so the channel can't tell a late return from good news. `tool.available` reads "Good news, Alice: a tool you asked about is free again. Pick your dates on LendLoop: <link>". It does not name the tool, so the channel does not learn who wants what; the link (`/tools/<id>`) needs a sign-in. For loan events, the channel no longer shows the tool, the dates, the outcome (approved, declined, cancelled) or that someone is overdue. Dates in particular reveal when a tool and often its owner are away. The link is safe to show because `/loans/<id>` needs a sign-in and answers NOT_FOUND to anyone who is not a party. The first name stays because, in a shared channel, a message with no name reaches nobody; dropping it too would need per-person delivery (Discord DMs through a bot, or email), which is the real fix for a deployment holding sensitive data. The payload to n8n carries neither the tool name nor the dates, so they are not in n8n's execution history either.

Discord posts are sent with the suppress-embeds flag, so the link never unfurls into a preview. n8n 3.6.4's Discord node silently drops an `allowed_mentions` field (checked by importing and running the workflow against a mock), so mention safety in n8n rests on the sanitising above and on templates that contain no mentions. Alerts sent from Convex (section 4.5) do set `allowed_mentions: { parse: [] }`.

**n8n → Convex** (`https://<deployment>.convex.site`):

| Endpoint | Request | Response |
|---|---|---|
| `GET /n8n/overdue-loans` | no body | `{ v: 1, reminderDate, loans: [{ loanId, reminderKey, borrowerFirstName, link }] }`, at most 100 loans. A loan already reminded today (a `sent` row for today's key) is left out. The rest are ordered by the date of their last sent reminder, oldest first (never reminded counts as oldest), then by end date. With more than 100 overdue loans, the ones left out today go first tomorrow, so nobody is starved; each loan is then reminded every ⌈n/100⌉ days rather than daily. Up to 2,000 overdue loans are considered per call. Each call also records `lastOverdueFetchAt`. n8n posts `borrowerFirstName` and `link` and writes back with `loanId` and `reminderKey`; nothing else is sent. |
| `POST /n8n/reminder-status` | `{ v: 1, reminderKey, loanId, status: "sent" \| "failed", channel: "discord", n8nExecutionId, error? }` | `{ result: "recorded" \| "duplicate" \| "updated" \| "ignored" }`. Returns 400 if the `reminderKey` prefix is not the `loanId`, if the loan is unknown, or if the key's date is not today (UTC). Yesterday's key is accepted for one hour after midnight UTC, for a run that straddles it. Returns `ignored` without recording anything if the loan was returned or cancelled after the fetch, which is a real race rather than an error. |
| `POST /n8n/notification-check` | `{ v: 1, eventId, loanId }` | `{ send: boolean }`, read only. `send` is false once `notify:<eventId>` is `sent`. Returns 400 unless an outbox row with that `eventId` exists for that `loanId`. n8n asks this after replying 202 and before posting to Discord. |
| `POST /n8n/automation-events` | `{ v: 1, idempotencyKey, kind: "notification" \| "workflow_error", status, eventId?, loanId?, channel: "discord" \| "n8n", workflow?, n8nExecutionId, error? }` | Same as above. The key must be `notify:<eventId>` for a notification or `n8n-error:<n8nExecutionId>` for a workflow error, otherwise 400. This means n8n cannot overwrite reminder or outbox records by choosing a key. A notification is also rejected with 400 unless an outbox row with that `eventId` exists for that `loanId`. |

### 4.4 Idempotent write-backs

`automationEvents.idempotencyKey` is unique per logical event: `notify:<eventId>`, `reminder:<loanId>:<date>`, `n8n-error:<executionId>`, `outbox-dead:<eventId>`, `outbox-unconfirmed:<eventId>` or `missed-run:<date>`. The upsert works as follows:

| Existing row | Incoming | Result |
|---|---|---|
| none | any | insert, `recorded` |
| `sent` | any | no change, `duplicate`. A late `failed` never overwrites a success. |
| `failed` | `sent` | becomes `sent`, `updated` |
| `failed` | `failed` | `updatedAt` refreshed, `duplicate` |

Convex has no unique indexes. Uniqueness holds anyway because mutations are serializable: a racing duplicate conflicts, Convex retries it, and the retry sees the row.

n8n does not deduplicate on its own any more. It used to record the `eventId` in a Remove Duplicates node before posting, so an event whose Discord post failed could never be sent again. Now it asks `POST /n8n/notification-check` and posts only while Convex has no `sent` confirmation, so a replayed request, a Convex retry and an admin resend are each posted at most once after a confirmed send. Two copies of the same event arriving within the same few seconds, before either has written back, can both be posted; that needs a duplicate inside the 300 s window and is accepted.

`error` text is redacted before storage (`https?://…` becomes `[url]`, runs of 24 or more token characters become `[redacted]` unless the run is exactly a UUID, cut to 300 characters) and kept only in the admin-only `detail` field. Event ids are UUIDs, so they survive and an alert can be traced to its outbox row. n8n redacts the same way before sending, so a Discord webhook URL, which contains its token, does not leak through an error message.

### 4.5 Failures never fail silently

| Failure | Where it shows |
|---|---|
| n8n unreachable, or rejects the webhook | Outbox retries, then `dead` and a `delivery_failure` row. Shown on the admin health page and in the loan activity, with Retry and "Retry all failed". Convex also alerts the ops channel (see below). |
| n8n accepted the event but crashed, or Discord stayed down past n8n's retries | No `sent` confirmation within 15 minutes (or a `failed` write-back) gives an `outbox-unconfirmed` `delivery_failure` row with a Resend button (section 4.2, step 7). The crash case also alerts ops from Convex. |
| Discord or HTTP node fails inside n8n | Node-level retries (3 tries, 5 s apart). After that the execution fails and the Error Handler workflow posts to the ops Discord channel and writes a `workflow_error` row to Convex. |
| Some reminders in a batch fail | Each failed post is written back as `failed`. A write-back that itself fails three times is routed to an error output and counted instead of stopping the loop, so the remaining borrowers are still reminded. The run then ends with Stop and Error ("x of n reminders failed to send, y could not be recorded in Convex"), which triggers the Error Handler. |
| n8n down, so the daily schedule never fires | The hourly Convex cron `missedRunCheck` sees `lastOverdueFetchAt` is more than 26 h old and writes a `missed_run` row, at most once per UTC day. |

**Retention.** A daily cron deletes `delivered` outbox rows after 30 days, `dead` outbox rows after 90 days (they carry a first name and, for rows written before the payload was trimmed, a tool name and dates), and automation events after 180 days. Each pass deletes at most 500 rows per kind and schedules another pass at once while it is still deleting full batches, so it catches up after a backlog. The audit log is kept.

**Who gets told.** `missed_run` and `delivery_failure` rows happen exactly when n8n may be down, so they cannot rely on n8n's Error Handler. When `OPS_DISCORD_WEBHOOK_URL` is set, Convex posts the first occurrence of each (per idempotency key) straight to that Discord webhook from an action, with `allowed_mentions: { parse: [] }`, link previews suppressed and redirects refused. The alert names the event type and event id, never a person or a tool. When the variable is not set, these failures are only **recorded**: they appear on the admin Integration health tab and in the loan activity, and nobody is notified. A failed alert post is logged and not retried; the record stays either way.

n8n's own webhook answers 401 to a bad signature without raising an error, so a burst of forged requests does not flood the ops channel. Those requests are still saved as executions in n8n's execution list (`saveDataSuccessExecution: all`), which is where to look.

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
| `OPS_DISCORD_WEBHOOK_URL` | Optional. A Discord webhook URL for ops alerts sent directly from Convex (section 4.5). Usually the same channel as the n8n credential `LendLoop Discord ops`. Unset means failures are recorded but not announced. |

The typed `env` export from `convex/_generated/server` is `process.env` with types, generated from `convex/convex.config.ts`. Tests fill it with `vi.stubEnv`. (The repo's root `lib/env.ts` is the Next.js app's env reader and is not used by Convex.)

**Decisions for this build:**

- Only one Convex deployment is wired to n8n, with one set of three workflows.
- n8n runs with `GENERIC_TIMEZONE=Asia/Kolkata`, and the reminder fires at 09:00 there. Convex still computes "today" and "overdue" in UTC.
- There are two Discord credentials, `LendLoop Discord neighbours` for notifications and `LendLoop Discord ops` for alerts. Both may point at the same webhook URL if you only want one channel.

## 6. Running locally

For a quick local run without any accounts, Convex can run as an anonymous local deployment. The full setup with Clerk and a cloud deployment is in [`SETUP.md`](./SETUP.md).

```sh
bun install
CONVEX_AGENT_MODE=anonymous bunx convex dev --once   # local backend on 127.0.0.1:3210; writes .env.local and convex/_generated
bunx convex env set ADMIN_EMAILS you@example.com     # repeat for the six variables in section 5 (placeholders are fine locally)
docker compose -f n8n/docker-compose.yml up -d       # n8n on http://127.0.0.1:5678 (see n8n/README.md)
```

A local Convex deployment has no public URL, and n8n's SSRF protection blocks private ranges. The full round trip (Convex ↔ n8n ↔ Discord) therefore needs a cloud Convex dev deployment (`bunx convex dev` after `bunx convex login`) and n8n's request webhook exposed through the webhook gate and a tunnel (`bun run gate`, then cloudflared, ngrok or localhost.run). The commands are in `n8n/README.md`, "Public webhook through the gate". Unit tests do not need any of this.

## 7. Tests

```sh
bun run test        # vitest + convex-test (NOT `bun test`, which is Bun's own runner)
bun run typecheck
bun run lint
bun run check:n8n   # fails if any exported workflow contains a secret
```

| Suite | Covers |
|---|---|
| `users.test.ts` | Admin bootstrap (verified only, case-insensitive), demotion with an audit row, UNAUTHENTICATED paths, no email stored, a stored first name kept when a later token has none ("Neighbour" only for a new user) |
| `tools.test.ts` | The public list returns exactly `{name, category}` and hides tools on loan, owner-only edit and delete (admins included), validation, removal cascades, availability |
| `loans.test.ts` | Non-party gets NOT_FOUND, wrong party gets FORBIDDEN, admin cannot act on loans, date rules, overlap and race, every illegal transition, the outbox payload's exact key set, mention neutralising, the request note visible to both parties and to nobody else, and no approval while another loan on the tool is overdue |
| `admin.test.ts` | FORBIDDEN on every admin function for plain users, admin removal mid-loan, all loans, Trusted lender, lenders, activity redaction, each loan's newest public automation event in `listAllLoans` (a `workflow_error` alone leaves it empty) |
| `stats.test.ts` | `admin.stats` is FORBIDDEN for plain users and UNAUTHENTICATED signed out; on a fixture of seven loans every number matches its definition: neighbours and new ones, listings by category, rolling request windows and weekly buckets, approval rate and reply time leaving out unanswered requests, on-time returns by UTC day, and the most-borrowed ranking with a removed tool |
| `hmac.test.ts` | A vector computed independently with `openssl dgst -sha256 -hmac`, tampered body, method, path or secret, ±300 s window, malformed headers |
| `http.test.ts` | 401, 400, 413 and 405 paths, replay inside the window (duplicate) and outside it (401), overdue payload, same-day suppression and next-day key, rotation of a backlog over 100 loans, idempotent upserts (`recorded`, `duplicate`, `updated`), key/kind binding, reminder keys for other days and for loans no longer overdue, notification write-backs that match no outbox event, the pre-send check (including a `tool.available` event, whose `sent` record carries no loan id), redaction |
| `tests/node/check-no-secrets.test.ts` | The committed workflows pass, and the fixtures with a Discord URL, credential `data`, `pinData`, a hex secret or a real `convexSiteUrl` all fail |
| `tests/node/n8n-workflows.test.ts` | Runs the JavaScript of the Code nodes and checks the workflow graph: the pre-send check sits between the 202 and the Discord post, no Remove Duplicates node, failed reminder write-backs are counted and loop back, no channel message holds the tool or dates, a signed `tool.available` event verifies, payloads with and without the old tool and dates fields verify, one missing a first name or link does not, suppress-embeds on every Discord node, UUIDs survive redaction. Signature canonicalisation in both directions with non-ASCII text (see 7.1), the trailing-slash `convexSiteUrl` fix, and error-handler ids for trigger-level failures |
| `tests/node/webhook-gate.test.ts` | The webhook gate: 404 for every other path, 405 for other methods, a correctly signed request forwarded, 401 without reaching n8n for missing headers, a wrong secret, a stale or future timestamp, a signature for another path or body, malformed signatures and a body that is not UTF-8, the process refusing to start without a secret of at least 32 characters, 413 by `Content-Length` and while streaming, only `Content-Type` and `X-LendLoop-*` forwarded to the fixed path, 504 on an upstream timeout and 502 when n8n is down, and non-ASCII bytes passed unchanged to a real HTTP upstream |
| `tests/node/sanitize.test.ts` | Links, masked links, channel and role mentions and markdown are defanged; UUIDs survive redaction |
| `photos.test.ts` | Upload URL auth and hourly cap, `photoUrl` on every signed-in tool and loan view (list, get, mine, loan, admin) and its absence from the public list, content-type and 5 MB checks, a missing file, no reuse of another listing's photo, replace and clear deleting the old file, owner-only, the internal seed mutations |
| `onboarding.test.ts` | A notification per loan transition with the right recipient (lender for requests, borrower for answers and returns, the other party for cancellations), the decline reason reaching only the borrower and never the outbox, one outbox row per transition still; daily reminders (starts tomorrow, due tomorrow, overdue) sent once per loan per day and again the next day for an overdue loan, nothing to the lender, no outbox rows; the welcome sent once, also for a seeded fresh row, and never to pre-onboarding accounts; checklist progress from real data, the name step, tour skip vs complete, dismissal; `resetFresh` wiping the fresh account including other people's loans and notifications about it, refusing any other user, doing nothing when none is registered, and only one fresh account; `resetOnboarding`; seeded loan notifications going to the right people, and seeded automation history keyed `seed:*` with no outbox rows |
| `tests/node/search.test.ts` | Browse search: case, accents, word forms ("driller" finds drills), related matches through the stock-photo keyword groups and a few links ("driller" also finds impact drivers and screwdriver sets, "washer" finds washing machines), category names, name matches ranked before description and related matches |
| `tests/node/tour-steps.test.ts` | Tour steps for users and admins, optional steps dropping out, and where the step card is placed (below, above the phone tab bar, clamped to the screen, centred) |
| `seed.test.ts` | The demo seed (`convex/seed.ts`, run by `scripts/seed-demo.ts`, see `docs/DEMO.md`): a second run creates nothing and resets nothing, no outbox rows or scheduled functions, `seed.*` audit rows with no actor, an upserted user is the row the first real sign-in finds, an issuer mismatch aborts, an owner's own same-named listing is left alone, every state reviewers need, and dates that obey the loan rules |
| `watches.test.ts` | `availabilityDetail` and `blockedRanges` for free, booked, on-loan, back-to-back and overdue tools (the overdue range matches what `loans.request` refuses), no identity in ranges; watch and unwatch idempotency, own-tool and removed-tool refusals, the watch cap; notifying watchers once on return, overdue return and cancelled booking, not on a cancelled request or while the tool is out with someone else, re-arming, batching over 50 watchers, removed tools; watcher delivery records kept off the loan's activity; notification listing, unread cap, owner-only `markRead`, `markAllRead` |
| `outbox.test.ts` | Retry clearing the dead-letter failure, and re-alerting when the retry dies; a late `failed` write-back after `sent` not flagging; dead-row retention and batch continuation. Also: the signed bytes equal the stored payload, 503/503/network/200 ending `delivered` at 4 attempts, 401 going `dead` after 1 attempt with exactly one failure event, 404 retried, `redirect: "error"`, the attempt cap, the sweeper's cap on stuck rows, double `deliver` sending once, admin retry and "Retry all failed", unconfirmed deliveries flagged once and resendable, ops alerts sent once without mentions, sweeper recovery, missed-run check, retention |

### 7.1 End-to-end check that was run locally

The test used a local anonymous Convex backend, n8n 3.6.4 in Docker, and a mock Discord server on the host. It used throwaway credentials and an SSRF override for the run only; both were removed afterwards and n8n was re-imported clean.

| Scenario | Observed |
|---|---|
| `loans.request` on real Convex | The outbox delivered on attempt 1 and n8n returned 202. The owner got "Hi Alice, a neighbour asked to borrow your *Ladder*…" without the borrower's note, and Convex recorded `notify:<eventId>` as `sent`. (That was the wording at the time; messages now carry only a first name and a link, see section 4.3.) |
| Overdue Reminders, first run | The signed GET was accepted, one reminder was sent ("Hi Zoë, *＠everyone Hedge trimmer* was due back…"), and the write-back returned `recorded`. |
| Overdue Reminders, second run the same day | Ended at "Nothing overdue" with no Discord message. |
| Discord returning 500 | 3 tries, then a `failed` reminder written back to Convex, then the execution failed with "1 of 1 reminders failed". |
| Webhook with a wrong secret, or a timestamp 400 s old | 401 `{"error":"unauthorized"}` |
| Notification whose Discord send fails | 3 tries, a `failed` write-back, then the Error Handler alerted ops and recorded `n8n-error:<id>`, with the event id redacted. |

That local run did not cover real Discord, Clerk sign-in, a cloud Convex deployment or the public route through a tunnel. Those were covered afterwards by a real run: Clerk sign-in in a browser, a cloud Convex deployment, n8n in Docker behind the webhook gate and a public tunnel, and a real Discord channel. A request posted to Discord and came back to Convex as "sent" on the loan's timeline. This is the setup the live demo runs on. (Tailscale Funnel was the first plan for the public route, but the tailnet policy does not allow it.)

That run used ASCII data for the inbound webhook. Non-ASCII signing is covered by a unit test instead. A Convex-signed payload containing `Zoë's ＠drill （big） 🔧` is put through the workflow's "Canonical" expression, an HMAC computed like the Crypto node's, and the "Verify" code, and it verifies. Decoding the body as Latin-1 instead fails, which shows the test is sensitive to encoding. The reverse direction (an n8n-signed write-back with non-ASCII error text, verified by Convex) is covered as well. The test models n8n's UTF-8 decoding in-process; it has not been repeated against a live n8n container.

## 8. Production changes

The full list is in `docs/PRODUCTION.md`. The ones that matter most:

- Run n8n on managed infrastructure with Postgres and queue mode, and back up `N8N_ENCRYPTION_KEY`.
- Run n8n on a stable host and apply the webhook gate's rule at its reverse proxy or WAF (one public path and method, a body limit, rate limits), and keep the editor private.
- Rotate the HMAC secrets with a dual-key overlap and a key id in the signature header.
- Add a claim step before sending a reminder, so a manual re-run after a lost write-back cannot double-send.
- Deliver to individual people (email or DM) with consent, instead of to a shared channel.
- Add a Clerk `user.deleted` webhook to anonymise user rows.
- Add per-user rate limits (`@convex-dev/rate-limiter`).
- Use per-neighbourhood timezones.
- Stream Convex logs to Datadog or Axiom. Convex already alerts ops on dead deliveries, unconfirmed notifications and missed runs when `OPS_DISCORD_WEBHOOK_URL` is set; `workflow_error` alerts still go through n8n.
