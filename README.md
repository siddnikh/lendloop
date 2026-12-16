<h1 align="center">LendLoop</h1>

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="design/assets/logo/primary/logo-on-dark.svg"><img src="design/assets/logo/primary/logo.svg" alt="LendLoop" height="56"></picture></p>

<p align="center"><b>Borrow what you need. Lend what you don't.</b><br>
A neighbourhood lending app for tools, appliances, party gear and more, built as the take-home for Fluence International's Full-Stack Developer role.</p>

## Walkthrough video

<!-- VIDEO: replace this comment with the walkthrough link or embed -->
*A short video of me walking through the product and the code goes here.*

## Try it live

**https://lendloop-nu.vercel.app**

Three reviewer accounts are ready, in a neighbourhood that already has listings, requests and loans in every state. The password for all three is shared in the submission email.

| Account | Username | Best for |
|---|---|---|
| Alex, a regular neighbour | `tester_user` | Lending, borrowing and "Notify me" |
| Jordan, an admin | `tester_admin` | The admin dashboard: what needs attention, integration health and stats |
| Riya, brand new | `tester_new` | The welcome, the guided tour and the first steps checklist (reset every night) |

A short "things to try" list for each account is in [`docs/DEMO.md`](./docs/DEMO.md). You can also sign up with any email you can read.

**How the demo is hosted.** The website is on Vercel, the backend is a Convex cloud deployment, and sign-in is Clerk in development mode. n8n runs in Docker on my Mac mini. The only public way in is a tunnel to a small gate that checks every request's signature before it reaches n8n. A health check on the Mac mini runs every 5 minutes, restarts anything that has stopped and messages me on Telegram when something breaks or recovers. In a real production setup the demo would also run on its own deployment, so reviewer accounts never share a database with real users. Here, for a take-home, they share one.

## Contents

1. [Tech stack](#tech-stack)
2. [Screenshots](#screenshots)
3. [Roles and what each person can do](#roles-and-what-each-person-can-do)
4. [How the interface was designed](#how-the-interface-was-designed)
5. [Architecture](#architecture)
6. [Security and data minimisation](#security-and-data-minimisation)
7. [Local setup](#local-setup)
8. [Environment variables](#environment-variables)
9. [If this went to production](#if-this-went-to-production)
10. [Where to find things](#where-to-find-things)
11. [All documentation](#all-documentation)

## Tech stack

| Layer | What I used |
|---|---|
| Web app | Next.js 16 (App Router), TypeScript, React, hosted on Vercel |
| UI | shadcn/ui on Tailwind v4, one marigold theme, light and dark |
| Auth | Clerk (username or email and password, JWT passed to Convex) |
| Backend and database | Convex: queries, mutations, HTTP endpoints, cron jobs, file storage for photos |
| Automation | n8n in Docker (three workflows) posting to Discord, signed with HMAC both ways |
| Quality | vitest and convex-test (419 tests), typecheck, lint, a secret check for workflows, GitHub Actions CI with gitleaks and osv-scanner |
| Tooling | bun |

## Screenshots

**The app**

<p align="center">
<img src="docs/screenshots/browse-phone.png" width="23%" alt="Browse on a phone">
<img src="docs/screenshots/tool-request-phone.png" width="23%" alt="A tool's page with Pick dates, on a phone">
<img src="docs/screenshots/loan-owner-phone.png" width="23%" alt="A lender reviewing a request">
<img src="docs/screenshots/requests-borrower-phone.png" width="23%" alt="A borrower's requests in dark mode">
</p>
<p align="center">
<img src="docs/screenshots/landing-desktop.png" width="49%" alt="Public landing page">
<img src="docs/screenshots/browse-desktop.png" width="49%" alt="Browse, with categories in the sidebar and each lender's face">
</p>
<p align="center">
<img src="docs/screenshots/incoming-desktop.png" width="49%" alt="The Lending page with requests waiting for an answer">
<img src="docs/screenshots/list-tool-desktop.png" width="49%" alt="Listing a tool with a live preview">
</p>
<p align="center">
<img src="docs/screenshots/browse-desktop-dark.png" width="49%" alt="Browse in dark mode">
<img src="docs/screenshots/onboarding-tour-desktop.png" width="49%" alt="The guided tour a brand-new neighbour sees on their first visit">
</p>

**The admin dashboard.** What needs attention comes first, then integration health and stats.

<img src="docs/screenshots/admin-desktop.png" alt="Admin dashboard with items needing attention, integration health and stats">

**The n8n workflows** (exported, with no secrets, in [`n8n/workflows/`](./n8n/workflows))

*Request notification.* A webhook receives a signed loan event, verifies the signature, answers 202, asks Convex whether it was already posted, posts to Discord and writes the result back to Convex.

<img src="docs/screenshots/n8n-request-notification.png" alt="n8n request notification workflow">

*Daily overdue reminders.* Every morning it fetches overdue loans from a signed Convex endpoint, sends one reminder each, and records each send back in Convex.

<img src="docs/screenshots/n8n-overdue-reminders.png" alt="n8n overdue reminders workflow">

*Error handler.* If either workflow fails, it alerts an ops channel and records the failure in Convex, where admins see it.

<img src="docs/screenshots/n8n-error-handler.png" alt="n8n error handler workflow">

**The Discord channel.** Real alerts from testing, each carrying only a first name and a sign-in link. The earlier ones link to a local run.

<img src="docs/screenshots/discord-channel.png" width="70%" alt="Discord channel with LendLoop notifications and reminders">

## Roles and what each person can do

| Person | What they can do |
|---|---|
| **Visitor** (signed out) | See the landing page and a read-only list of tool names and categories. No owners or details. |
| **Neighbour** (user) | List things with real photos; edit or delete their own listings; browse everything with live availability; ask to borrow for up to 14 days; approve, decline or cancel; mark things returned; tap "Notify me" on something that's out and get an alert when it's back. |
| **Admin** | Everything a neighbour can do, plus an admin dashboard: overdue loans and stale requests first, then integration health (failed deliveries with Retry), stats, all loans, removing any listing, and marking a lender as Trusted. Admins can't act on other people's loans. |

Roles are checked on the server in every Convex function, never only in the UI. How that works: [`docs/SECURITY.md`](./docs/SECURITY.md#roles-and-access-control).

## How the interface was designed

I started from the people, not the data model. The borrower is on a phone and wants a ladder by Saturday. The lender wants to say yes or no without reading much. The admin needs to know what needs attention.

After the first working version, I tested it hands-on as each of them and wrote down every moment I got stuck. Those notes changed the product:

- **Real photos and real faces.** Owners upload their own photos, and each lender shows their profile photo and when they joined. Until an owner uploads a photo, a matching stock photo stands in, labelled as one.
- **Borrow without leaving Browse.** A quick-view window shows only what you need to decide, with the calendar inside it.
- **Blocked dates explain themselves.** For example "Booked by a neighbour", along with whether the owner can free the date.
- **Nothing disappears.** Tools that are out stay visible with a "Notify me" button.
- **Every empty screen says what to do next**, and brand-new neighbours get a short tour and a first steps checklist.
- **The admin page leads with what needs you.** Overdue loans and stale requests come first.
- **Copy reads like a consumer app.** Warm, short, sentence case, one verb for borrowing, and never guilt-tripping about late returns.

The full list of what I noticed, the rules I took from it and what changed is in [`docs/UI_PRINCIPLES.md`](./docs/UI_PRINCIPLES.md). The design system, tokens and contrast checks are in [`design/DESIGN.md`](./design/DESIGN.md).

## Architecture

```mermaid
flowchart LR
  Browser["Browser"] -->|"pages"| Next["Next.js on Vercel"]
  Browser <-->|"sign-in"| Clerk["Clerk"]
  Browser <-->|"Convex client (WebSocket), Clerk JWT"| Convex["Convex"]
  Convex -->|"outbox, signed POST"| Tunnel["Tunnel"]
  Tunnel --> Gate["Webhook gate (checks signature)"]
  Gate --> N8N["n8n in Docker"]
  N8N -->|"signed: notification-check, automation-events"| Convex
  Sched["Daily 09:00 schedule"] --> N8N
  N8N -->|"signed: overdue-loans, reminder-status"| Convex
  N8N --> Discord["Discord"]
  N8N -.->|"on failure"| Err["Error workflow"]
  Err --> Discord
  Err -->|"signed: workflow_error"| Convex
```

Vercel serves the pages, and the browser then talks to Convex directly over a WebSocket with a Clerk token. Convex holds all the rules: roles, the loan state machine and every check. When a loan changes, the mutation writes the loan, an audit row and an outbox row in one transaction. A scheduled action signs that outbox row and sends it to n8n, retrying until n8n accepts it. n8n verifies the signature, asks Convex whether the event was already posted, posts to Discord and writes the result back, where it shows on the loan's timeline. The daily reminder run works the other way round: n8n fetches overdue loans from a signed Convex endpoint and records each reminder it sends.

Deeper detail: the state machine, outbox and data model are in [`docs/BACKEND.md`](./docs/BACKEND.md), and the functions the frontend calls are in [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md).

## Security and data minimisation

Following one request from start to finish:

1. **Sign-in.** Clerk issues a token, and Convex verifies it on every call. A user's role comes from the database, never from the browser.
2. **Every function checks who you are.** Public Convex functions go through auth builders, and a lint rule fails CI if one skips them. A user who isn't part of a loan gets "not found", so loan IDs can't be probed.
3. **Signed in both directions.** Convex signs each webhook to n8n with HMAC-SHA256, and n8n signs its calls back with a separate secret. Each signature covers the timestamp, method, path and body, inside a 5-minute window. The receiving side verifies before it reads the body: the gate and n8n on one side, Convex on the other. A bad signature gets a bare 401.
4. **Secrets stay out of the repo.** Secrets live only in Convex environment variables and n8n credentials. `bun run check:n8n` fails the build if an exported workflow contains a webhook URL, a secret-like value or saved test data, and CI runs gitleaks over the whole git history.
5. **Nothing is posted twice.** Every write-back carries an idempotency key (for example `notify:<eventId>` or `reminder:<loanId>:<date>`), so a retry updates the same record instead of adding one. Before posting, n8n asks Convex whether the event was already sent.
6. **Failures are never silent.** If n8n is down, nothing is lost: delivery retries with backoff (up to 6 attempts over about 3 hours), then lands in a dead-letter list that an admin can retry. n8n nodes retry 3 times, and an error workflow alerts an ops channel and records the failure in Convex. Convex also flags any event n8n never confirmed and any day the reminder run didn't happen.
7. **Browser hardening.** The app sends a strict Content-Security-Policy, HSTS and anti-framing headers.

**What data leaves the app.** As little as each step needs:

| Where it goes | What it carries |
|---|---|
| Public page | Tool name and category only, for tools not currently on loan |
| Convex to n8n (loan events) | Event id and type, time, loan id, the recipient's first name and role, and a sign-in link |
| n8n from Convex (overdue loans) | Loan id, a reminder key, the borrower's first name and a link, at most 100 at a time |
| Discord | A first name, a generic sentence and the link. Mentions like `@everyone` are neutralised and links don't unfurl |

Emails, user IDs, phone numbers, notes, tool descriptions, decline reasons and dates never go to n8n or Discord. Emails aren't stored at all: they're read from the token only to work out who is an admin. Old delivery records are deleted after 30 to 180 days.

The readable version, with links to the code and tests behind each claim, is [`docs/PRIVACY_AND_SECURITY.md`](./docs/PRIVACY_AND_SECURITY.md). The reference detail (headers, error codes, retry schedule) is in [`docs/SECURITY.md`](./docs/SECURITY.md), and the backend design is in [`docs/BACKEND.md`](./docs/BACKEND.md).

## Local setup

You need bun, Docker, and free accounts for Clerk, Convex and Discord (for a webhook URL). Every step below is spelled out in [`docs/SETUP.md`](./docs/SETUP.md).

1. **Install.** `bun install`
2. **Clerk.** Create an application with password sign-in. Add a JWT template named `convex` with the claims listed in [`docs/SETUP.md`](./docs/SETUP.md#local-setup) (it carries the email, name and photo Convex needs; without it, admin checks quietly fail).
3. **Convex.** Run `bunx convex login`, then `bunx convex dev` and leave it running. It writes `NEXT_PUBLIC_CONVEX_URL` to `.env.local`. Then set the six Convex variables from the table below with `bunx convex env set NAME value`. Generate each HMAC secret with `openssl rand -hex 32`.
4. **The app.** Add the two Clerk keys to `.env.local` (see [`.env.example`](./.env.example)), then `bun run dev` and open http://localhost:3000. Signing in with a verified address listed in `ADMIN_EMAILS` makes you an admin.
5. **n8n.** Start it with the included docker-compose file:
   ```sh
   cd n8n && cp .env.example .env   # fill N8N_ENCRYPTION_KEY and N8N_RUNNERS_AUTH_TOKEN with openssl rand -hex 32
   docker compose up -d
   docker compose exec n8n n8n import:workflow --separate --input=/workflows
   ```
6. **Wire up the workflows** in the editor at http://127.0.0.1:5678. Create the four credentials (two HMAC secrets with the same values as Convex, two Discord webhooks), set `convexSiteUrl` in each workflow's Config node to your `https://<deployment>.convex.site`, set the error workflow, and publish all three. The exact names are in [`n8n/README.md`](./n8n/README.md#credentials-create-by-hand-exact-names).
7. **Expose only the webhook.** Convex in the cloud has to reach n8n, but n8n itself should never be public. Copy the Convex-to-n8n secret into `n8n/.env.gate`, run `bun run gate`, put a tunnel (cloudflared, ngrok or localhost.run) in front of it, and set `N8N_REQUEST_WEBHOOK_URL` to `<tunnel>/webhook/lendloop/request-events`. Commands: [`n8n/README.md`](./n8n/README.md#public-webhook-through-the-gate).
8. **Try it.** Sign in as two users, list a tool as one and request it as the other. The request appears in Discord and on the loan's timeline. Optionally, `TESTER_PASSWORD=... bun scripts/seed-demo.ts` creates the demo neighbourhood and reviewer accounts.

Checks: `bun run test`, `bun run typecheck`, `bun run lint`, `bun run check:n8n` and `bun run build`. CI runs all five on every push.

## Environment variables

Names only; no values are committed. [`.env.example`](./.env.example) and [`n8n/.env.example`](./n8n/.env.example) are the source of truth, and [`docs/SETUP.md`](./docs/SETUP.md#environment-variables) explains each one.

| Where | Names |
|---|---|
| `.env.local` and Vercel | `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` |
| Vercel build only | `CONVEX_DEPLOY_KEY` |
| Convex deployment | `CLERK_JWT_ISSUER_DOMAIN`, `ADMIN_EMAILS`, `APP_URL`, `N8N_REQUEST_WEBHOOK_URL`, `CONVEX_TO_N8N_HMAC_SECRET`, `N8N_TO_CONVEX_HMAC_SECRET`, `OPS_DISCORD_WEBHOOK_URL` (optional) |
| `n8n/.env` | `N8N_ENCRYPTION_KEY`, `N8N_RUNNERS_AUTH_TOKEN`, `N8N_PUBLIC_WEBHOOK_BASE`, `N8N_EDITOR_BASE_URL`, `GENERIC_TIMEZONE` |
| `n8n/.env.gate` | `GATE_HMAC_SECRET` |
| n8n credentials (not env) | The two HMAC secrets again, and the Discord webhook URLs |

## If this went to production

**For the people using it**

- Personal notifications by email or push, with on/off switches and quiet hours, instead of one shared Discord channel.
- Block and report for users and listings, with a review queue for admins.
- A verified email before borrowing, passkeys, and bot protection at sign-up.
- Delete my account and data in the app, plus a privacy policy and terms.

**Under the hood: staying on AWS**

For production I'd stick with AWS as the stack, so LendLoop runs on the same platform as Fluence's other products: **Cognito** for sign-in and roles, **API Gateway + Lambda** or **ECS Fargate** for the app, **RDS** with **KMS** encryption, **CloudTrail** for audit, **Bedrock with Guardrails** for any AI features, and **Sentry + Datadog** for errors and monitoring. The mapping is in [How this maps to Fluence's stack](./docs/PRODUCTION_BRIEF.md#how-this-maps-to-fluences-stack).


- Separate dev, staging and production, each with its own Convex deployment and a Clerk production instance.
- Notifications moved off n8n onto a queue (Redis to start), and the daily reminder onto a plain cron job. If n8n stays, it runs on a stable host (on AWS: **ECS Fargate** with **RDS Postgres**, behind an **ALB with WAF** that exposes only the one webhook path).
- On AWS: email through **SES**, **SQS** if the queue lives on AWS, HMAC keys in **Secrets Manager** with two active keys for rotation, and logs and alarms in **CloudWatch** plus Sentry. Photos in private **S3** behind **CloudFront**.

The short version of what I'd change and why is in [`docs/PRODUCTION_BRIEF.md`](./docs/PRODUCTION_BRIEF.md). The full technical list is in [`docs/PRODUCTION.md`](./docs/PRODUCTION.md).

## Where to find things

```
app/            Next.js routes: the public landing page, sign-in, and the signed-in app under (app)/
components/     UI: screens/ (one per page), tools/ (browse, quick view, calendar), onboarding/, ui/ (shadcn)
convex/         The backend: schema, every query and mutation, HTTP endpoints for n8n, outbox, crons, seed
convex/lib/     Shared server code: auth builders, HMAC, sanitising, dates, error codes
lib/            Frontend helpers: search, formatting, blocked dates, avatars
n8n/            docker-compose, the three exported workflows, the webhook gate and the secret check
tests/          convex/ for backend tests (convex-test), node/ for workflows, gate, headers and UI helpers
scripts/        seed-demo.ts, which creates the demo neighbourhood and reviewer accounts
design/         The design system, tokens and the scripts that generate the logo and illustrations
docs/           Everything written for reviewers, plus screenshots
public/         Stock photos (with credits) and icons
.github/        CI, secret scan, dependency scan and Dependabot
```

**If you want to see…**

| What | Open |
|---|---|
| Auth and roles | [`convex/lib/functions.ts`](./convex/lib/functions.ts), [`convex/lib/auth.ts`](./convex/lib/auth.ts), [`convex/users.ts`](./convex/users.ts), [`eslint.config.mjs`](./eslint.config.mjs), [`proxy.ts`](./proxy.ts) |
| The loan state machine | [`convex/loans.ts`](./convex/loans.ts) |
| Outbox and HMAC signing | [`convex/outbox.ts`](./convex/outbox.ts), [`convex/lib/hmac.ts`](./convex/lib/hmac.ts) |
| Endpoints n8n calls | [`convex/http.ts`](./convex/http.ts), [`convex/n8nEndpoints.ts`](./convex/n8nEndpoints.ts) |
| The n8n workflows | [`n8n/workflows/`](./n8n/workflows), [`n8n/docker-compose.yml`](./n8n/docker-compose.yml) |
| The webhook gate | [`n8n/scripts/webhook-gate-handler.ts`](./n8n/scripts/webhook-gate-handler.ts) |
| Workflow secret check | [`n8n/scripts/check-no-secrets.ts`](./n8n/scripts/check-no-secrets.ts) |
| In-app notifications and "Notify me" | [`convex/notifications.ts`](./convex/notifications.ts), [`convex/watches.ts`](./convex/watches.ts), [`components/app/notifications-bell.tsx`](./components/app/notifications-bell.tsx) |
| Onboarding tour and checklist | [`components/onboarding/`](./components/onboarding) |
| Search | [`lib/search.ts`](./lib/search.ts) |
| Admin dashboard and stats | [`convex/admin.ts`](./convex/admin.ts), [`components/screens/admin/`](./components/screens/admin) |
| Scheduled jobs | [`convex/crons.ts`](./convex/crons.ts), [`convex/maintenance.ts`](./convex/maintenance.ts) |
| Demo seed | [`scripts/seed-demo.ts`](./scripts/seed-demo.ts), [`convex/seed.ts`](./convex/seed.ts), [`convex/lib/seedWorld.ts`](./convex/lib/seedWorld.ts) |
| Tests | [`tests/convex/`](./tests/convex), [`tests/node/`](./tests/node) |
| CI | [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) |
| Design tokens | [`design/tokens.css`](./design/tokens.css), [`app/globals.css`](./app/globals.css) |
| Security headers | [`next.config.ts`](./next.config.ts) |

**What the brief asked for, and where it is**

| Deliverable | Where |
|---|---|
| App source | This repository |
| Exported n8n workflows | [`n8n/workflows/`](./n8n/workflows) |
| Local setup, including n8n | [Local setup](#local-setup) and [`n8n/docker-compose.yml`](./n8n/docker-compose.yml) |
| Environment variables | [Environment variables](#environment-variables) |
| Architecture | [Architecture](#architecture) |
| Security and data minimisation | [Security and data minimisation](#security-and-data-minimisation) |
| Production note | [If this went to production](#if-this-went-to-production) |

## All documentation

An index grouped by topic is in [`docs/README.md`](./docs/README.md).

- [`docs/DEMO.md`](./docs/DEMO.md): reviewer logins and what to try.
- [`docs/UI_PRINCIPLES.md`](./docs/UI_PRINCIPLES.md): what I noticed while testing, and what changed.
- [`design/DESIGN.md`](./design/DESIGN.md): the design system.
- [`docs/SETUP.md`](./docs/SETUP.md): the full local setup, every environment variable and the test suites.
- [`docs/BACKEND.md`](./docs/BACKEND.md): backend design, state machine, outbox and the end-to-end checks.
- [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md): the Convex functions and types the frontend uses.
- [`docs/SECURITY.md`](./docs/SECURITY.md): roles, integration security and data exposure, in reference detail.
- [`docs/PRIVACY_AND_SECURITY.md`](./docs/PRIVACY_AND_SECURITY.md): the readable privacy and security story, with links to code and tests.
- [`docs/PRODUCTION_BRIEF.md`](./docs/PRODUCTION_BRIEF.md) and [`docs/PRODUCTION.md`](./docs/PRODUCTION.md): what I'd change for production.
- [`n8n/README.md`](./n8n/README.md): n8n setup, credentials and the webhook gate.
- [`SPEC.md`](./SPEC.md): the original brief, and my decisions where it left room.
