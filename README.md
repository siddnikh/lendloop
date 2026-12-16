<h1 align="center">LendLoop</h1>

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="design/assets/logo/primary/logo-on-dark.svg"><img src="design/assets/logo/primary/logo.svg" alt="LendLoop" height="56"></picture></p>

<p align="center"><b>Borrow what you need. Lend what you don't.</b><br>
A neighbourhood tool-lending app, built as the take-home for Fluence International's Full-Stack Developer role.</p>

<p align="center">
<img src="docs/screenshots/browse-phone.png" width="23%" alt="Browse tools on a phone">
<img src="docs/screenshots/tool-request-phone.png" width="23%" alt="Requesting a tool on a phone">
<img src="docs/screenshots/loan-owner-phone.png" width="23%" alt="A lender reviewing a request">
<img src="docs/screenshots/requests-borrower-phone.png" width="23%" alt="A borrower's requests in dark mode">
</p>

## Walkthrough video

<!-- VIDEO: replace this comment with the walkthrough link or embed -->
*A short video of me walking through the product and the code goes here.*

## Try it live

**https://lendloop-nu.vercel.app**

Sign up with any email you can read; Clerk sends a one-time code. Two test accounts are also seeded, one lender and one borrower, along with demo neighbours, tools and loans, so there is something to borrow straight away. I'm happy to share the test logins on request.

**How this demo is hosted, honestly:**

- **Website:** served by Vercel.
- **Backend:** a Convex deployment. It is the same one I developed and tested against, not a separate production deployment.
- **Sign-in:** Clerk is running in development mode, so you may see a small "Development mode" label on the sign-in screens.
- **Notifications:** request alerts go through n8n, which runs in Docker on my Mac mini. A signed webhook gate and a free tunnel sit in front of it. If that machine sleeps or the tunnel drops, the app keeps working, but the Discord alerts stop until they reconnect. I keep the machine awake while the demo is being reviewed.

[What I'd change for production](#what-id-change-for-production) covers the move to a production Clerk instance, a separate Convex production deployment and a hosted n8n with a stable URL.

## Contents

- [Try it live](#try-it-live)
- [In thirty seconds](#in-thirty-seconds)
- [How to read this repo](#how-to-read-this-repo)
- [The thinking behind the interface](#the-thinking-behind-the-interface)
- [Features](#features)
- [Architecture](#architecture)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Roles and access control](#roles-and-access-control)
- [Integration security and reliability](#integration-security-and-reliability)
- [Data minimisation](#data-minimisation)
- [Testing](#testing)
- [What I'd change for production](#what-id-change-for-production)
- [More documentation](#more-documentation)

## In thirty seconds

Neighbours list tools they're happy to lend. Others browse them, pick dates and ask to borrow. The owner approves or declines, and gets it back. Every request pings the neighbourhood's Discord through n8n, and a daily n8n job nudges anyone who is late returning something. Each loan page shows a live timeline of what the automation did.

| | |
|---|---|
| **Stack** | Next.js 16 (App Router) on Vercel, Clerk, Convex, a self-hosted n8n in Docker, TypeScript throughout, shadcn/ui on Tailwind v4, bun |
| **Roles** | `user` and `admin`, enforced on the server in every Convex function, never in the UI |
| **Automation** | Two n8n workflows, a request notification and daily overdue reminders, plus an error workflow. Signed with HMAC in both directions, with retries, a dead-letter queue and an admin health page |
| **Quality** | 281 tests in 22 files, typecheck, lint and an n8n secret scan, all passing and run in CI with a production build |

The brief is in [`SPEC.md`](./SPEC.md). Section 9 there lists my decisions where the brief left room.

## How to read this repo

If you have ten minutes, I'd look at these, in this order:

1. [`convex/lib/functions.ts`](./convex/lib/functions.ts) and [`convex/lib/auth.ts`](./convex/lib/auth.ts): the auth builders that every public function goes through, and a lint rule that fails CI if a function skips them.
2. [`convex/loans.ts`](./convex/loans.ts): the loan state machine, date overlap rules and the transactional outbox.
3. [`convex/outbox.ts`](./convex/outbox.ts) and [`convex/n8nEndpoints.ts`](./convex/n8nEndpoints.ts): signed delivery to n8n with retries, and the signed endpoints n8n calls back.
4. [`n8n/workflows/`](./n8n/workflows): the three workflows, committed with no secrets (a check enforces that).
5. [`components/screens/`](./components/screens) and [`design/DESIGN.md`](./design/DESIGN.md): the interface and the rules behind it.

## The thinking behind the interface

I started from who uses this and what they're trying to do, not from the data model.

- **The borrower** is on their phone, wants a ladder by Saturday, and has never used the app before. They need to find it, see that it's free on their dates, and ask, in under a minute.
- **The lender** gets a ping and wants to say yes or no without reading much. Then they want to know when the thing is coming back.
- **The admin** is a moderator, not a user of the marketplace. They need clarity and density, not charm.

After the first version worked, I tested it hands-on as each of those people and wrote down every moment I got confused or stuck. Those 15 notes became 12 standing UI rules, and each one changed the product: real photos, borrowing from a quick-view window, dates that explain why they're blocked, "Notify me" for tools that are out, and an admin page that leads with what needs attention. The notes, the rules and what changed are in [`docs/UI_PRINCIPLES.md`](./docs/UI_PRINCIPLES.md).

That gave me a few rules that shaped every screen.

**One obvious next step.** Every screen has exactly one marigold button, and it's always the thing you most likely want to do next. On a phone the primary action lives in a sticky bar above the tab bar: "Pick Dates" turns into "Request to Borrow" once you've chosen. On a pending request, Approve and Decline sit there for the lender. A cancel button is never the most prominent thing on a page.

**Always say what happens next.** Each loan card has a small four-step tracker (Requested, Approved, Borrowed, Returned) and one line of plain English under it: "Waiting for Maya to reply", "Arjun picks it up on Sun, Dec 20, in 5 days", "Due back tomorrow". Statuses are never shown by colour alone; each has an icon and a label.

**People, not records.** Neighbours appear by first name with an initials avatar in one of four warm tones. Marigold is reserved for "You". The borrower's message is quoted right on the lender's card, so most decisions don't need a click. Only first names are ever shown to other users.

**Cute, but grown-up.** The charm lives in shapes and illustration, never in the information. Buttons and status chips are soft pills, like stickers, and every category has its own small line illustration over a marigold blob. Exactly three moments get a small, earned celebration: your first listing, approving a loan, and closing the loop when a tool comes back. All three are CSS-only, and they switch off under `prefers-reduced-motion`. Copy is friendly and specific ("Loop closed. Thanks for lending your drill.") but never jokey about dates or status.

**One colour, used with restraint.** Marigold `#FDCD1D` is the only brand colour. It's always a fill behind ink-coloured text, never text on white, because yellow text fails contrast. Links and focus rings use a darker ochre. Light and dark themes share one token set in [`design/tokens.css`](./design/tokens.css), and a script checks every text and background pair for WCAG AA, including the avatar tones.

**Honest about the system.** Every action shows a pending state, then a toast or an inline error with a retry. Lists have skeletons shaped like the real cards, so nothing jumps when data arrives. Empty states tell you what to do next, rather than just saying "nothing here". Dates are calendar days, and you can't pick a day that's already over where you are.

**Built on Vercel's Web Interface Guidelines.** Every control is reachable by keyboard with a visible focus ring. Tap targets are at least 40px. Inputs have real labels. Content clears the sticky bars, and the bottom safe area is respected on phones.

The public landing page shows only tool names and categories: no owners, no descriptions. Signing in is the price of seeing who has what.

<p align="center">
<img src="docs/screenshots/landing-desktop.png" width="49%" alt="Public landing page">
<img src="docs/screenshots/incoming-desktop.png" width="49%" alt="Incoming requests with the borrower's message quoted">
</p>
<p align="center">
<img src="docs/screenshots/browse-desktop-dark.png" width="49%" alt="Browse in dark mode">
<img src="docs/screenshots/list-tool-desktop.png" width="49%" alt="Listing a tool with a live preview">
</p>

### How the design was made

- **The logo** is two interlocking rings: a tool goes out and comes back, so the loop closes. The rings animate together once on the landing page.
- **Assets are scripts, not files.** The logo, the category illustrations and the app icons are SVG generated from [`design/scripts/`](./design/scripts), so they are small, theme-aware and reproducible.
- **The UI kit is [shadcn/ui](https://ui.shadcn.com),** restyled through tokens rather than one-off overrides. Clerk's sign-in is themed with the same tokens, so signing in doesn't drop you into someone else's purple.
- **I audited it before I polished it.** I screenshotted every screen at phone and desktop widths, in light and dark, signed in as different users. Then I wrote down each problem (duplicate buttons, a select 12px shorter than its neighbour, a booking calendar that let people in India pick yesterday) and fixed it. The plan is in [`design/POLISH_PLAN.md`](./design/POLISH_PLAN.md).

## Features

| Requirement (SPEC.md) | Where it lives |
|---|---|
| Public page: name, tagline, read-only tool list (name and category only), "Sign in to lend or borrow" | `app/(public)/page.tsx`, `components/landing/`, `api.tools.listPublic` |
| List, edit and delete a tool (name, category, condition, description) | `convex/tools.ts`, `app/(app)/tools/new`, `app/(app)/tools/[id]/edit` |
| Browse all tools with availability, filter by category | `app/(app)/tools`, `api.tools.list` |
| Request to borrow for a date range | `api.loans.request` |
| Approve, decline, cancel, mark returned | `api.loans.approve`, `decline`, `cancel`, `markReturned` |
| My listings, My requests, Incoming requests | `app/(app)/listings`, `requests`, `incoming` |
| Roles `admin` and `user`, enforced in Convex | `convex/lib/functions.ts`, `convex/lib/auth.ts` |
| Admin: remove any listing, view all loans, mark a Trusted Lender | `convex/admin.ts`, `app/(app)/admin` |
| n8n workflow 1: request notification (webhook) | `n8n/workflows/request-notification.json` |
| n8n workflow 2: daily overdue reminders (fetch, send, write back) | `n8n/workflows/overdue-reminders.json` |
| Signing, secrets, idempotency, retries and error workflow | see [Integration security](#integration-security-and-reliability) |
| Bonus: automation activity on each loan | `api.activity.forLoan`, shown on the loan page |

Beyond the brief: owners upload real photos of their tools; "Notify me" alerts (in-app bell plus Discord through the same signed n8n pipeline) when a tool that's out comes back; a calendar that explains every blocked date; borrowing from a quick-view window on Browse; an admin dashboard that leads with what needs attention; an admin integration health page (outbox counts, dead and unconfirmed deliveries, workflow failures, Retry, Resend and Retry All Failed), an audit log, and a check that records it if the daily reminder run never happens (and posts to an ops Discord webhook when `OPS_DISCORD_WEBHOOK_URL` is set).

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

How a request notification flows: a loan mutation checks authorisation, writes the loan, an audit row and a `webhookOutbox` row in one transaction, and schedules `outbox.deliver`. That action signs the stored payload and POSTs it to n8n. n8n verifies the signature, answers 202, posts to Discord and writes the result back to Convex, where it shows up on the loan. A fuller sequence and the state machine are in [`docs/BACKEND.md`](./docs/BACKEND.md).

Overdue reminders: n8n calls the signed `GET /n8n/overdue-loans` at 09:00 (`GENERIC_TIMEZONE`, default Asia/Kolkata), sends one Discord message per loan, and posts `reminder-status` back. Convex decides what "today" and "overdue" mean (UTC) and hands n8n a `reminderKey`, so the two sides cannot disagree about which day a reminder belongs to.

All dates are calendar days in UTC, for everyone. A user in the Americas cannot pick "today" late in their evening, and a user in India can still pick "yesterday" early in their morning. Per-neighbourhood timezones are on the production list.

## Local setup

You need bun, Docker, and free accounts for Clerk, Convex and a Discord server (for a webhook URL). Use bun throughout, not npm.

1. Install dependencies.

   ```sh
   bun install
   ```

2. Create a Clerk application with email and password sign-in. Note the publishable key, the secret key and the Frontend API URL (for example `https://<slug>.clerk.accounts.dev`). Then create a JWT template named `convex` (Configure, JWT templates) with these claims:

   ```json
   { "aud": "convex", "name": "{{user.full_name}}", "given_name": "{{user.first_name}}",
     "email": "{{user.primary_email_address}}", "email_verified": "{{user.email_verified}}" }
   ```

   The app always asks Clerk for this template (`components/providers/convex-client-provider.tsx`). The plain session token from Clerk's built-in Convex integration carries no email or name, so admin checks and display names would silently fail with it.

3. Create the Convex deployment and write the Next.js env file.

   ```sh
   bunx convex login
   bunx convex dev
   ```

   The first run creates a dev deployment and writes `NEXT_PUBLIC_CONVEX_URL` to `.env.local`. The push fails until the six Convex environment variables below exist (they are declared in `convex/convex.config.ts`), so set them in the next step; `convex dev` will pick up the change. Leave it running.

4. Set the Convex environment variables. These are never put in a file.

   ```sh
   bunx convex env set CLERK_JWT_ISSUER_DOMAIN https://<slug>.clerk.accounts.dev
   bunx convex env set ADMIN_EMAILS you@example.com
   bunx convex env set APP_URL http://localhost:3000
   bunx convex env set CONVEX_TO_N8N_HMAC_SECRET "$(openssl rand -hex 32)"
   bunx convex env set N8N_TO_CONVEX_HMAC_SECRET "$(openssl rand -hex 32)"
   bunx convex env set N8N_REQUEST_WEBHOOK_URL http://localhost:5678/webhook/lendloop/request-events
   ```

   Read the two HMAC secrets back with `bunx convex env get <NAME>`, because you paste the same values into n8n credentials in step 7.

5. Add the Clerk keys to `.env.local` (see [`.env.example`](./.env.example)): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. Then start the app in a second terminal.

   ```sh
   bun run dev
   ```

   Open http://localhost:3000. Signing in with an address listed in `ADMIN_EMAILS` (verified in Clerk) makes you an admin.

6. Start n8n.

   ```sh
   cd n8n
   cp .env.example .env     # fill N8N_ENCRYPTION_KEY and N8N_RUNNERS_AUTH_TOKEN with: openssl rand -hex 32
   docker compose up -d
   curl http://127.0.0.1:5678/healthz
   ```

   The editor is at http://127.0.0.1:5678, bound to loopback only. Create the owner account on first visit and back up `N8N_ENCRYPTION_KEY`; without it stored credentials cannot be decrypted.

7. Import the workflows and create the credentials.

   ```sh
   docker compose exec n8n n8n import:workflow --separate --input=/workflows
   ```

   In the n8n UI, create four credentials with these exact names: `LendLoop HMAC Convex→n8n` and `LendLoop HMAC n8n→Convex` (Crypto, "Hmac Secret", same values as the two Convex secrets), `LendLoop Discord neighbours` and `LendLoop Discord ops` (Discord Webhook; both may use the same URL). Select them on the nodes listed in [`n8n/README.md`](./n8n/README.md).

8. Configure and publish the workflows. In the "Config" node of each of the three workflows, set `convexSiteUrl` to your `https://<deployment>.convex.site` URL (the `.site` host, not `.cloud`). In Request Notification and Overdue Reminders, set Settings, Error Workflow to "LendLoop Error Handler". Publish all three, error handler included, from the editor or with `n8n publish:workflow --id=...` followed by `docker compose restart n8n` (the commands are in `n8n/README.md`).

9. Expose the webhook. Convex cloud has to reach n8n, and n8n blocks calls to private addresses (`N8N_SSRF_PROTECTION_ENABLED=true`), so `localhost` only works for the unit tests. Never expose n8n itself. Run the webhook gate, which forwards only signed POSTs to the one webhook path, with a 64 KB body limit and an 8 second timeout, and returns 404 for everything else:

   ```sh
   bun run gate      # listens on 127.0.0.1:5690
   ```

   Then put a tunnel in front of the gate (cloudflared, ngrok or localhost.run) and point `N8N_REQUEST_WEBHOOK_URL` at `<tunnel>/webhook/lendloop/request-events`. Details are in [`n8n/README.md`](./n8n/README.md). In production, n8n would run on a stable host behind a WAF instead.

10. Try it. Sign in as two users, list a tool as one, request it as the other, and check the Discord channel and the loan's activity section. To see the reminder, trigger "Overdue Reminders" manually in the n8n editor with an approved loan whose end date has passed.

Deploying the web app: import the repo into Vercel and set the four Next.js variables from the table below. `CONVEX_DEPLOY_KEY` is listed in `.env.example` for a build step that deploys Convex; the `build` script in `package.json` is a plain `next build`, so the Vercel build command has to be set up for that yourself (for example `bunx convex deploy --cmd 'bun run build'`).

## Environment variables

Names only; no values are committed. [`.env.example`](./.env.example) and [`n8n/.env.example`](./n8n/.env.example) are the sources of truth.

| Name | Where it lives | Purpose |
|---|---|---|
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local`, Vercel | Convex deployment URL for the browser client. Written by `convex dev`. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local`, Vercel | Clerk publishable key. |
| `CLERK_SECRET_KEY` | `.env.local`, Vercel (server only) | Clerk secret key used by the Next.js middleware. |
| `CONVEX_DEPLOY_KEY` | Vercel build only | Lets the build deploy Convex functions. |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | Clerk Frontend API URL; Convex verifies tokens against it. |
| `ADMIN_EMAILS` | Convex env | Comma-separated admin emails. Only verified emails count. |
| `APP_URL` | Convex env | Base URL for links in notifications. |
| `N8N_REQUEST_WEBHOOK_URL` | Convex env | Public URL of the request-notification webhook. |
| `CONVEX_TO_N8N_HMAC_SECRET` | Convex env, n8n credential `LendLoop HMAC Convex→n8n` | Signs Convex to n8n webhooks. |
| `N8N_TO_CONVEX_HMAC_SECRET` | Convex env, n8n credential `LendLoop HMAC n8n→Convex` | Verifies n8n to Convex calls. |
| `OPS_DISCORD_WEBHOOK_URL` | Convex env, optional | Discord webhook for ops alerts sent straight from Convex. Unset means failures are recorded only. |
| `N8N_ENCRYPTION_KEY` | `n8n/.env` | Encrypts credentials stored by n8n. Back it up. |
| `N8N_RUNNERS_AUTH_TOKEN` | `n8n/.env` | Shared secret between n8n and its task runners. |
| `N8N_PUBLIC_WEBHOOK_BASE` | `n8n/.env` | Public base URL for webhooks, trailing slash. |
| `N8N_EDITOR_BASE_URL` | `n8n/.env` | Editor URL. The editor stays private, bound to loopback. |
| `GENERIC_TIMEZONE` | `n8n/.env` | Timezone of the schedule trigger. |
| Discord webhook URLs | n8n credentials only | Not environment variables. Never in code or workflow JSON. |

Without the two Clerk keys and `NEXT_PUBLIC_CONVEX_URL`, the app shows a setup screen instead of failing.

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
- **Replay window:** 300 seconds either side, with no nonce. Every POST is idempotent or read-only, so replaying one changes nothing. The overdue GET is not read-only: a replay inside the window returns the same first names and links again and moves the missed-run heartbeat. That needs a captured request from inside TLS; a nonce cache would close it.
- **Verification:** Convex uses Web Crypto `crypto.subtle.verify` (constant time). n8n computes the HMAC in the Crypto node and compares in a Code node. Both parse the body only after the signature passes. Failures return `401 {"error":"unauthorized"}` with no reason; the reason (`missing_header`, `malformed`, `stale`, `bad_signature`) is logged without the body or signature.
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
| Convex to n8n webhook | `v`, `eventId`, `type`, `occurredAt`, `loanId`, `recipient { role, firstName }`, `tool { name }`, `dates { start, end }`, `link`. No email, no Clerk or user ids, no note, no tool description, no decline reason, no other party's name. A test asserts the exact key set. |
| n8n to Convex | Overdue fetch returns `loanId`, `reminderKey`, `borrowerFirstName`, `toolName`, `endDate`, `daysOverdue`, `link`, capped at 100 loans. |
| User table | Clerk user id, token identifier, first name, role, Trusted flag and timestamps. Emails are read from the token to compute the admin role and are never stored. |
| Text going to Discord | Control characters removed, `@` replaced with a full-width `＠` so a tool named `@everyone` cannot ping a channel, backticks dropped, lengths capped. |
| Retention | Delivered outbox rows are deleted after 30 days, failed ones after 90 days, and automation events after 180 days (a daily cron that catches up in batches). The audit log is kept. |

Reminders go to a shared Discord channel, addressed by first name. Real notifications to individuals would need contact details and consent; see production notes.

## Testing

```sh
bun run test        # vitest + convex-test (not `bun test`, which is Bun's own runner)
bun run typecheck
bun run lint
bun run check:n8n
```

All four pass: `bun run test` runs 22 files and 281 tests, and typecheck, lint and `check:n8n` report no errors or warnings. GitHub Actions (`.github/workflows/ci.yml`) runs the same four checks plus `bun run build` on every push and pull request, with no secrets. The suites in `tests/`:

| Suite | Covers |
|---|---|
| `users` | Admin bootstrap (verified emails only, case-insensitive), demotion with an audit row, unauthenticated paths, no email stored |
| `tools` | Public list returns exactly name and category and hides tools on loan; owner-only edit and delete (admins included); validation; removal cascades; availability |
| `loans` | Non-party gets NOT_FOUND, wrong party FORBIDDEN, admin cannot act on loans; date rules; overlap and races; every illegal transition; exact outbox payload keys; mention neutralising |
| `admin` | FORBIDDEN on every admin function for plain users; admin removal mid-loan; all loans; Trusted Lender; activity redaction |
| `hmac` | A signature vector computed independently with `openssl`; tampered body, method, path or secret; the 300 s window; malformed headers |
| `http` | 401, 400, 413 and 405 paths; replay inside and outside the window; overdue payload; same-day suppression; idempotent upserts; key and kind binding; redaction |
| `outbox` | Signed bytes equal stored payload; retries ending delivered; 401 going dead after one attempt; attempt cap; double deliver sends once; admin retry; sweeper recovery; missed-run check; retention |
| `check-no-secrets` | Committed workflows pass; fixtures containing a Discord URL, credential data, `pinData`, a hex secret or a real `convexSiteUrl` all fail |
| `security-headers` | The CSP, frame, sniffing, referrer, permissions and HSTS headers; the Clerk host decoded from the publishable key; Convex https and wss origins; no https upgrade against a local http backend |
| `webhook-gate` | Only signed POSTs to the one path pass; 404, 405 and 413 (by header and while streaming); upstream timeout and unreachable n8n |
| UI helpers | Display-name fallbacks, avatar tones, loan next-step copy, celebrations off under reduced motion, first bookable day across timezones |
| `smoke` | Typed env is filled in tests, an admin and a user can sign in, and the public list returns only name and category |

An end-to-end run was done locally with an anonymous local Convex backend, n8n 3.6.4 in Docker and a mock Discord server (throwaway credentials and an SSRF override, removed afterwards). It covered a request notification, the overdue reminder including same-day suppression, Discord failing with retries and write-back, bad signatures and stale timestamps, and the error handler. Results are in `docs/BACKEND.md` section 7.1. It was then run again for real: Clerk sign-in in a browser, a cloud Convex deployment, n8n in Docker behind the webhook gate and a public tunnel, and a real Discord channel. A request posted to Discord and came back to Convex as "sent" on the loan's timeline.

## What I'd change for production

The short list is below; the reasoning is in [`docs/PRODUCTION.md`](./docs/PRODUCTION.md).

- Move the live demo onto production infrastructure: a Clerk production instance on its own domain, a separate Convex production deployment (`convex deploy` as the Vercel build step), and a stable n8n URL in place of the tunnel to my machine.
- Run n8n on managed infrastructure with Postgres and queue mode, put the webhook behind a WAF with rate limits, and keep the editor private.
- Rotate HMAC secrets with a dual-key overlap and a key id in the signature header.
- Claim a reminder before sending it, so a manual re-run after a lost write-back cannot double-send.
- Deliver to individuals (email or DM) with consent instead of a shared channel.
- Handle Clerk `user.deleted` to anonymise user rows, and add per-user rate limits.
- Compute overdue per neighbourhood timezone, stream logs to an observability tool, and alert on dead deliveries, missed runs and workflow errors.

## More documentation

- [`docs/BACKEND.md`](./docs/BACKEND.md): backend design, state machine, integration details, tests and the end-to-end check.
- [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md): the Convex functions and types the frontend uses.
- [`n8n/README.md`](./n8n/README.md): n8n setup, credentials, import and export, the webhook gate and tunnel.
- [`docs/UI_PRINCIPLES.md`](./docs/UI_PRINCIPLES.md): the UI rules learned from hands-on testing, and what each one changed.
- [`design/DESIGN.md`](./design/DESIGN.md): the design system, tokens, components and contrast table.
- [`SPEC.md`](./SPEC.md): the brief and the decisions made where it was silent.
