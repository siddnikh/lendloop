# LendLoop review, round 1

Reviewed on 2026-12-15 against `FLUENCE_JOB.md` and `SPEC.md`, reading the code rather than the plans. Checks I ran: `bun run test` (9 files, 87 tests, all pass), `bunx tsc --noEmit` (exit 0), `bun run lint` (0 errors, 1 unused-variable warning in `design/scripts/build-preview.ts:103`), `bun run check:n8n` (3 files clean), and `n8n list:workflow` inside the running container (all three workflows are imported). Eight throwaway probe tests were written outside the repo, in `/private/tmp/claude-501/s/269148638430/scratchpad/probe/probe.test.ts`, and all eight reproduced the behaviour described below. The repo was not modified apart from this file.

"CONFIRMED" means I reproduced it with a probe test or it follows directly from code I read line by line. "PLAUSIBLE" means the code supports it but I did not execute it (mostly n8n runtime behaviour and Convex caching).

## Verdict

This is a strong submission on the dimension Fluence weights most. Access control is genuinely enforced in Convex: every public function goes through an auth builder, the role is read from the database, loan ids cannot be probed, the public list returns exactly name and category, and I found no way for a normal user to read or change another user's data, escalate their role, or set the Trusted Lender flag. The HMAC design (separate secrets per direction, method and path in the signed string, constant-time verify, timestamp window, signature checked before parsing) and the transactional outbox are above what most take-homes show, and the README is unusually honest about what was not run.

It would not pass a careful reviewer untouched, though. The findings that matter are: admin rights are not actually revoked when an address leaves `ADMIN_EMAILS`; the notification workflow acknowledges with 202 and marks the event as seen before the Discord send, so a longer Discord outage loses the notification permanently and an n8n crash loses it silently, which contradicts the "never fail silently" claim; a tool with an overdue, unreturned loan can be lent to a second person; an owner cannot get out of a future approved booking; and the whole thing has never been run with a real Clerk sign-in or a cloud Convex deployment. There is also repo hygiene that a hiring team will notice immediately (the job posting with salary notes, the agent plan, and agent-flavoured notes are committed). None of these are hard to fix.

## Findings

### High

**H1. Removing someone from `ADMIN_EMAILS` does not revoke their admin rights. CONFIRMED (probe P1).**
`convex/users.ts:25-28,51`, `convex/lib/auth.ts:32-36`, `components/app/session.tsx:27-45`.
The role is only recomputed inside `users.ensureCurrent`, which the browser calls once per page load. `requireAdmin` trusts the stored `users.role`. A removed admin who simply never calls `ensureCurrent` again (an open tab, or direct calls to the Convex API with their Clerk token) keeps `admin.removeTool`, `setTrustedLender`, `listAllLoans`, `auditFor` and `retryOutbox` indefinitely. The probe changed `ADMIN_EMAILS`, then successfully called `setTrustedLender` and `removeTool`, and `users.me` still reported `admin`. The same applies if the person's verified email changes in Clerk. The README sentence "removing an address demotes that person at their next visit" describes the cooperative case only.
Fix: make `requireAdmin` re-derive the right on every call, for example `user.role === "admin"` and the token's verified email is still in `ADMIN_EMAILS` (the identity is already available in the builder), or store admins in a table with an explicit revoke mutation. Add a test that an ex-admin is refused without calling `ensureCurrent`.

**H2. Request notifications can be lost after n8n has answered 202, and in one case lost silently. Loss on crash CONFIRMED on the Convex side (probe P8); n8n-side behaviour PLAUSIBLE from the workflow JSON.**
`n8n/workflows/request-notification.json` (node order: "Signature valid?" → "Respond 202" → "Skip replays" → ... → "Notify Discord"), `convex/outbox.ts:195-200`, `convex/admin.ts:192`.
Convex marks the outbox row `delivered` as soon as n8n returns 202. n8n then records the `eventId` in Remove Duplicates before it posts to Discord. Two consequences. First, if Discord is down for more than the node's 3 tries at 5 seconds, the notification is gone for good: the outbox row is `delivered`, `admin.retryOutbox` only accepts `dead` rows, and even a manual resend would be dropped as a replay. The failure is visible (failed write-back, error workflow), but there is no way to redeliver. The six-attempt backoff in Convex only protects the Convex to n8n hop, not the hop the user cares about. Second, if n8n crashes or is restarted between the 202 and the write-back, nothing is recorded anywhere: probe P8 shows a delivered outbox row with no `notify:` event produces no activity item and no health-page entry even after the sweeper runs. That is a silent failure, against `docs/BACKEND.md` section 4.5.
Fix: reconcile in Convex. In `outbox.sweep`, flag `delivered` rows older than a few minutes that have no `notify:<eventId>` automation event as `delivery_failure`, and let `retryOutbox` re-send them. In n8n, move "Skip replays" after a successful Discord send, or drop it and rely on the idempotent `notify:<eventId>` write-back plus a pre-send check.

**H3. The authenticated product has never been exercised end to end. CONFIRMED from the docs and the environment.**
`README.md` Testing section, `docs/BACKEND.md` section 7.1, `.env.local` (holds only Convex variables, no Clerk keys).
The local run used an anonymous local Convex backend and a mock Discord. Real Clerk sign-in, a cloud Convex deployment, real Discord and the public webhook route were not run, and there is no git remote or deployed URL. Admin bootstrap depends on the Clerk token carrying `email`, `email_verified` and `given_name`; if the Clerk Convex integration omits any of them the app fails closed (nobody becomes admin, everyone is called "Neighbour"), which is safe but would wreck a demo. The interview is a walkthrough, so this is the biggest practical risk.
Fix: create the Clerk app and a cloud Convex dev deployment, sign in as an admin and two users, run one request through to a real Discord channel, and replace the "not run" paragraph with what was observed.

### Medium

**M1. A tool that is overdue and not returned can be approved for a second borrower. CONFIRMED (probe P2).**
`convex/loans.ts:29-42,82,141`, `convex/lib/views.ts:113-118`.
`assertNoApprovedOverlap` compares date ranges only. An approved loan whose end date has passed no longer overlaps any future range, so while `availability` correctly shows `on_loan`, a new request for today is accepted and can be approved. The probe ended with two `approved` loans on one tool. The date picker has the same gap because the stale range lies in the past.
Fix: in `request` and `approve`, treat any approved loan with `endDate < today` as extending to today (or reject while such a loan exists), and add the test.

**M2. An owner cannot get out of a future approved booking, and the error message tells them to do something impossible. CONFIRMED (probe P3).**
`convex/loans.ts:189-195,230-235`, `convex/tools.ts:227-231`.
For an approved loan that has not started, `cancel` is borrower-only (owner gets FORBIDDEN), `markReturned` refuses because it has not started, and `tools.remove` refuses with "Mark it returned or cancel the booking first." The owner has no action available until the borrower cooperates or the start date arrives. `docs/API_CONTRACT.md` documents this as intended, but it is a dead end for the person whose property it is.
Fix: let the owner cancel an approved loan before its start date (a new `cancelReason: "owner"` and a notification to the borrower), and correct the message.

**M3. Notifications are broadcast to a shared channel, and tool names can carry links into it. Broadcast CONFIRMED from the workflows; link pass-through CONFIRMED (probe P4).**
`n8n/workflows/request-notification.json` ("Compose ..." and "Notify Discord"), `n8n/workflows/overdue-reminders.json` ("Send reminder"), `convex/lib/sanitize.ts:32-34`.
Every member of the "neighbours" channel sees who asked for what, the exact dates, who was declined and who is overdue. The posting asks to notify "the relevant user"; this notifies everyone, and dates of a loan also reveal when a tool (or its owner) is away. The README acknowledges it, which helps, but for a team that works on clinical data this is the data-minimisation question they will press on. Separately, `sanitizeOutbound` neutralises `@` and backticks only. The probe confirmed `[Claim prize](https://evil.example/x)` and bare URLs survive unchanged, so any signed-in user can make the trusted LendLoop webhook post a clickable link (60 characters in a tool name, 40 in a first name taken from Clerk). Channel mentions such as `<#id>` and markdown also pass.
Fix: strip or defang `http(s)://`, `[`, `]`, `(`, `)`, `<`, `>` and markdown characters in `sanitizeOutbound`, send through an HTTP Request node with `allowed_mentions: { parse: [] }` and the suppress-embeds flag, and consider dropping names and dates from the channel message ("You have a new request" plus the link, which already requires sign-in).

**M4. One 404 from n8n dead-letters an event with no retry. CONFIRMED (probe P5).**
`convex/outbox.ts:23,204`.
n8n answers 404 for a webhook whose workflow is not published, which is exactly the state during an import, a re-publish or the "deactivate and reactivate" step in `n8n/README.md`. Every loan event in that window goes straight to `dead` after a single attempt and needs an admin to click Retry on each one. A 401 caused by clock skew behaves the same way.
Fix: treat 404 as retryable (keep 400, 401, 403, 410, 413, 422 terminal), and add a bulk "retry all dead" admin action.

**M5. The overdue run stops at the first failed write-back, and large backlogs starve. PLAUSIBLE (workflow JSON) and CONFIRMED by reading for the cap.**
`n8n/workflows/overdue-reminders.json` ("Record reminder status" has `retryOnFail` but no `onError`), `convex/n8nEndpoints.ts:30-37`.
If the write-back for one loan fails three times, the execution errors inside the loop and the remaining borrowers get no reminder that day; the loan that was already messaged is not recorded, so a manual re-run sends it twice (`docs/PRODUCTION.md` admits the double-send). The docs line "The run continues" is true for Discord failures only. Also, the endpoint returns the 100 oldest overdue loans and the workflow fetches once, so with more than 100 overdue loans the same oldest 100 are reminded every day and the rest never are.
Fix: set `onError: continueErrorOutput` on the write-back and count it as a failure, and either page the fetch until it returns nothing or order by least recently reminded.

**M6. No security headers. CONFIRMED.**
`next.config.ts` (no `headers()`), no `vercel.json`.
There is no Content-Security-Policy, `X-Frame-Options` or `frame-ancestors`, `Referrer-Policy`, `X-Content-Type-Options` or `Permissions-Policy`. I found no XSS: all user text is rendered through React, and the one `dangerouslySetInnerHTML` (`components/brand/inline-svg.tsx:26`) only takes static generated assets. But the posting names OWASP explicitly, the app has state-changing buttons that could be clickjacked, and the README says nothing about headers.
Fix: add a `headers()` block with a CSP that allows Clerk and the Convex origin, `frame-ancestors 'none'`, and the usual trio, and add one line to the README.

**M7. Operational failures are recorded but nobody is told. CONFIRMED.**
`convex/maintenance.ts:25-33`, `convex/outbox.ts:141-150`, `README.md` ("a check that notifies you if the daily reminder run never happens").
`missed_run` and `delivery_failure` rows only appear on the admin health tab. If n8n is down, which is precisely when those rows are written, no alert goes anywhere. The README wording overstates it.
Fix: change "notifies" to "records", or send these two kinds to the ops Discord webhook directly from a Convex action.

**M8. Repo hygiene a hiring team will see first. CONFIRMED (`git ls-files`).**
`FLUENCE_JOB.md`, `PLAN_BACKEND.md` (65 KB), `SPEC.md` section 9, `design/IMAGE_PROMPTS.md`, `AGENTS.md`, `CLAUDE.md`, `README.md` Testing section.
The committed posting includes the salary range and application-status notes. `SPEC.md` section 9 contains lines such as "The user asked for it", "on the Mac mini" and "Higgsfield or treg images are optional and depend on credits". The README says "I did not rerun typecheck, lint or `check:n8n` for it" (all three pass; I ran them). `docs/API_CONTRACT.md` is written as a diff against `PLAN_BACKEND.md` rather than as a standalone contract. There is no CI and no remote. LLM use is allowed by the posting, so the issue is not that it shows, but that internal working notes are shipped as deliverables.
Fix: remove `FLUENCE_JOB.md` and `PLAN_BACKEND.md` (or move the plan to `docs/` trimmed), rewrite `SPEC.md` section 9 in your own voice, make the API contract standalone, state the check results plainly, and add a small GitHub Actions workflow running the four commands.

### Low

**L1. Expired requests stay `requested` forever. CONFIRMED (probe P6).** `convex/loans.ts:84-95,129-134`. A request whose start date passed can never be approved but still blocks a new request for the same tool and counts toward the ten-request cap until the borrower cancels by hand. Fix: expire them in the daily cron or ignore them in both checks.

**L2. The replay claim in the README is inaccurate. CONFIRMED.** `convex/http.ts:68-72`, `convex/n8nEndpoints.ts:27-28`. "The GET is read-only" is false: it is a mutation that moves `lastOverdueFetchAt`. A captured GET replayed inside 300 seconds returns borrower first names and tool names again and resets the missed-run clock. Low because it needs a captured signed request over TLS. Fix: correct the sentence; optionally add a nonce cache.

**L3. Write-backs are not cross-checked against Convex state. CONFIRMED by reading.** `convex/n8nEndpoints.ts:62-113`. A `notification` write-back may name any existing loan with any `eventId` (no check that an outbox row with that `eventId` and `loanId` exists), and `recordReminder` accepts any valid date, including future ones, for a loan in any status. Only a holder of the n8n secret can do this, so it is defence in depth. Fix: look up the outbox row by `eventId` and require today's key for reminders.

**L4. The sweeper has no attempt cap. CONFIRMED (probe P7).** `convex/outbox.ts:216-225`. A row that repeatedly gets stuck in `delivering` is re-sent every sweep forever; the probe reached nine attempts against `MAX_ATTEMPTS = 6`. Fix: send it to `dead` once `attempts >= MAX_ATTEMPTS`.

**L5. Time-dependent queries may serve yesterday's answer. PLAUSIBLE.** `convex/tools.ts:38`, `convex/lib/views.ts:95,113`. `listPublic`, availability and `isOverdue` call `todayUtc()` inside queries. Convex re-runs a query when data changes, not when the clock does, so on a quiet board a tool can keep showing as available or not overdue past midnight UTC. Fix: pass a client-supplied day as an argument, or touch a daily "clock" document from a cron.

**L6. Everyone lives in UTC. CONFIRMED by reading; acknowledged in `docs/PRODUCTION.md`.** `convex/lib/dates.ts:9`, `components/app/date-range-field.tsx:44-48`. In the evening in the Americas the picker will not allow "today"; in the early morning in India it allows yesterday. Worth one sentence in the README rather than only in production notes.

**L7. `declineReason` is free text that admins can read.** `convex/lib/views.ts:205`, `convex/admin.ts:56`. The README says the note is private to the two parties, which is true, but the decline reason is equally personal and goes to every admin through `listAllLoans` and `loans.get`. Fix: strip it for non-parties, or say so.

**L8. Redaction removes the ids needed to debug.** `convex/lib/sanitize.ts:39` and the identical regex in the three workflows. Any run of 24 token characters is replaced, which includes UUID event ids and Convex ids; `docs/BACKEND.md` section 7.1 notes the event id came out redacted in the ops alert. Fix: exempt UUID-shaped strings or send the id in a separate field.

**L9. Container hardening gaps. CONFIRMED by reading `n8n/docker-compose.yml`.** Good: loopback-only port, pinned tags, external task runners, `N8N_BLOCK_ENV_ACCESS_IN_NODE`, SSRF protection, pruning. Missing: image digests, `security_opt: no-new-privileges`, `cap_drop`, resource limits, `depends_on` with a health condition for the runner, and the workflows mount is read-write. The verified path is hard-coded as `/webhook/lendloop/request-events` in the "Canonical" node, so the `/webhook-test/` URL or any proxy path prefix fails with a 401 that then dead-letters (see M4).

**L10. Outbound `fetch` follows redirects.** `convex/outbox.ts:180`. The URL comes from an environment variable, so there is no user-controlled SSRF, but a redirect would resend the signed body elsewhere. Fix: `redirect: "error"`.

**L11. Admin removal leaves approved bookings in place.** `convex/admin.ts:15-42`. Pending requests are cancelled, but a future approved loan on a listing removed for cause stays approved. A test asserts this as intended; be ready to explain why.

**L12. Tests that claim slightly more than they test.** The README lists "overlap and races" for `loans`, but the overlap tests are sequential; real concurrency is not exercised (Convex's serializability makes the code correct, the claim is just loose). Nothing tests the JavaScript inside the n8n Code nodes, which is where the inbound signature comparison lives. `check-no-secrets` is heuristic and would miss a short secret in a non-sensitive key.

### Nits

- Reminder text reads "1 days ago" (`overdue-reminders.json`, "Send reminder").
- `NEXT_PUBLIC_CONVEX_SITE_URL` is documented but unused; the Vercel build does not deploy Convex (both admitted in the README).
- The canonical string joins fields with `.` without length prefixes (`convex/lib/hmac.ts:13`); safe today because routes are fixed, worth a comment.
- `request.text()` is hashed after UTF-8 decoding rather than as raw bytes (`convex/http.ts:31`); only differs for invalid UTF-8.
- `listPublic` and `list` without a category sort by category key descending, then newest (documented, but odd for users).
- `ensureCurrent` writes `lastSeenAt` on every page load, a write per visit that also invalidates `users.me`.
- Only the owner can mark a loan returned; if the owner disappears, the loan is overdue forever and reminders never stop.
- The n8n webhook returns 401 for a bad signature without any alert on the n8n side; repeated forgeries are only visible in Convex dead letters, and only for genuine senders.

## What is done well

- Every public Convex function uses `userQuery`, `userMutation`, `adminQuery` or `adminMutation`; the three exceptions (`tools.listPublic`, `users.me`, `users.ensureCurrent`) are explicit, and an ESLint rule blocks raw `query`, `mutation` and `action` imports under `convex/`. All automation entry points are `internalMutation` or `internalAction` and reachable only through signed HTTP actions.
- The role comes from the database, never from the token or arguments. Admin bootstrap requires `emailVerified === true`, the email is never stored, and there is a test for the unverified case.
- Non-parties get `NOT_FOUND` rather than `FORBIDDEN` on loans, so ids cannot be probed. Admins can read all loans but cannot act on them and do not see the borrower's note.
- `listPublic` returns exactly `{ name, category }` with no ids, and a test asserts the exact shape. View types (`toPublicPerson`, `toLoanView`) keep Clerk ids and internal user ids out of responses.
- HMAC: separate secret per direction, method and path inside the signed string, `crypto.subtle.verify` for constant-time comparison, strict header parsing, a 300-second window, body size and content-type guards, signature verified before JSON parsing, strict zod schemas, a single opaque 401, and a test vector produced independently with openssl.
- Transactional outbox: the event row is written in the same transaction as the loan change, claimed before sending, re-sent byte for byte, retried with jittered backoff, dead-lettered with a visible event, retryable by an admin, and swept when stuck.
- Idempotent write-backs with kind-bound keys, `sent` never downgraded by a late `failed`, and a server-issued `reminderKey` so Convex and n8n cannot disagree about the day.
- Secrets: nothing in the workflow JSON (credentials by reference, placeholder URL), a tested check script with bad fixtures, redaction of error text on both sides, Discord URLs only in n8n credentials.
- An audit log on every state change, retention crons, a missed-run heartbeat, and an admin integration health page that go beyond the brief.
- Documentation that states plainly what was and was not run, plus a credible production note.

## Questions an interviewer would ask

1. An admin's laptop is stolen and you remove them from `ADMIN_EMAILS`. When exactly do they lose access, and how would you prove it? (H1)
2. n8n answered 202 and then Discord was down for ten minutes. Where is that notification now, and how do you resend it? (H2)
3. Why acknowledge before doing the work, and why deduplicate before the send rather than after?
4. Why is 404 terminal when n8n returns 404 for an unpublished workflow? (M4)
5. Everyone in the Discord channel can see who borrowed what and who is overdue. How would you redesign this for patients and clinicians, and what would you need to store to do it? (M3)
6. What stops a user naming a tool with a phishing link that your bot then posts? (M3)
7. Bob never returned the drill. Can Carol borrow it today? Should she be able to? (M1)
8. I approved a booking for next week and my drill broke. What can I do in the app? (M2)
9. Why HMAC with a shared secret rather than mTLS, signed JWTs or n8n header auth? How do you rotate the secret without downtime?
10. The replay window is five minutes and there is no nonce. Which requests are safe to replay and which are not? (L2)
11. Convex has no unique constraints. Why is `idempotencyKey` still unique under concurrent write-backs?
12. Which is "today" for a loan due on the 15th: the borrower's, the owner's or the server's? (L6)
13. What happens with 500 overdue loans? (M5)
14. Where are your security headers, and what would the CSP need to allow for Clerk and Convex? (M6)
15. You wrote an audit log. Who can read it, how long is it kept, and how would you make it tamper-evident?
16. How would you port this to AWS (Cognito, Lambda, DynamoDB or RDS, EventBridge or SQS in place of the outbox)? The posting leans on AWS.
17. Which parts did an LLM write, how did you verify them, and what did you reject? The posting requires the application email to contain "pineapple" and an LLM disclosure line if an LLM writes it, so expect this topic.
18. It has not been run against real Clerk or a cloud deployment. What do you expect to break first? (H3)
