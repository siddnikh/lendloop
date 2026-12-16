<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="design/assets/logo/primary/logo-on-dark.svg"><img src="design/assets/logo/primary/logo.svg" alt="LendLoop" height="52"></picture>
  &nbsp;&nbsp;&nbsp;<b>×</b>&nbsp;&nbsp;&nbsp;
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/fluence-logo-dark.png"><img src="docs/assets/fluence-logo-light.png" alt="Fluence" height="52"></picture>
</p>

<h1 align="center">LendLoop</h1>

<p align="center"><b>A take-home submission for Fluence International's Full-Stack Developer role</b><br>
by Siddharth Nikhil · built in about 2 days (106 commits, 15 to 17 December 2026)</p>

<p align="center">⏱️ <b>28 hours</b> from first prompt to submission:<br>
<b>~5 h</b> me prompting, testing and reviewing · <b>~7.5 h</b> AI agents building on their own · <b>~15.5 h</b> off, sleep included</p>

<p align="center"><i>Borrow what you need. Lend what you don't.</i><br>
A neighbourhood lending app for tools, appliances and party gear, with n8n handling notifications and reminders.</p>

<p align="center">
  <a href="https://lendloop-nu.vercel.app"><b>Open the live app</b></a> ·
  <a href="#documentation"><b>Read the docs</b></a> ·
  <a href="#try-it-live"><b>Demo accounts</b></a>
</p>

## Walkthrough video

<!-- VIDEO: replace this comment with the walkthrough link or embed -->
*A short video of me walking through the product and the code goes here.*

## Screenshots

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

**The admin dashboard.** What needs attention comes first, then how the automation is running, then the numbers.

<img src="docs/screenshots/admin-desktop.png" alt="Admin dashboard with items needing attention, integration health and stats">

### The n8n workflows

All three are exported, with no secrets, in [`n8n/workflows/`](./n8n/workflows).

**1. Request notification.** Receives a signed loan event, checks the signature, replies straight away, asks Convex whether it was already posted, posts to Discord and reports back to Convex.

<img src="docs/screenshots/n8n-request-notification.png" alt="n8n request notification workflow">

**2. Daily overdue reminders.** Every morning it fetches overdue loans from a signed Convex endpoint, sends one reminder each, and records each send in Convex.

<img src="docs/screenshots/n8n-overdue-reminders.png" alt="n8n overdue reminders workflow">

**3. Error handler.** If either workflow fails, it alerts an ops channel and records the failure in Convex, where admins see it.

<img src="docs/screenshots/n8n-error-handler.png" alt="n8n error handler workflow">

**What arrives in Discord.** Each alert carries only a first name and a sign-in link: never the tool, the dates or who is late.

<img src="docs/screenshots/discord-channel.png" width="70%" alt="Discord channel with LendLoop notifications and reminders">

## Try it live

**https://lendloop-nu.vercel.app**

Make your own account with any email you can read, or use the three ready-made reviewer accounts: a regular neighbour, an admin and a brand-new user. The usernames and password are in the submission email and in [`docs/DEMO.md`](./docs/DEMO.md). The neighbourhood is already full of listings, requests and loans in every state.

**Things to try**

*As Riya, the brand-new neighbour (`tester_new`)*
- [ ] A welcome lands in the bell, and a short tour walks you through the real screens.
- [ ] The **First steps** checklist on Browse ticks itself off as you list something, ask to borrow and tap Notify me.

*As Alex, a regular neighbour (`tester_user`)*
- [ ] **Lending:** approve one request and decline another with a short reason.
- [ ] **Mark the pressure washer returned.** It's out with Arjun right now.
- [ ] **Find the overdue tent.** Bo was due to bring it back a few days ago.
- [ ] **Borrowing:** see a request in every state, from waiting to returned.
- [ ] **Search "driller".** It also finds the impact driver and the screwdriver set.
- [ ] **Notify me:** Alex is watching Jordan's projector. Mark it returned as Jordan, then come back as Alex to see the alert.

*As Jordan, the admin (`tester_admin`)*
- [ ] **The admin dashboard:** overdue loans and unanswered requests come first, then Health and Stats.
- [ ] Remove a listing, or mark a lender as Trusted.
- [ ] Take the tour from the account menu: admins get three extra steps.

Several reviewers share these accounts, so something may already be done. Riya's account resets to brand new every night.

**How the demo is hosted**

<p align="center">
<img src="docs/assets/logos/vercel.svg" height="30" width="30" alt="Vercel"> Vercel &nbsp;→&nbsp;
<img src="docs/assets/logos/convex.svg" height="30" width="30" alt="Convex"> Convex &nbsp;+&nbsp;
<img src="docs/assets/logos/clerk.svg" height="30" width="30" alt="Clerk"> Clerk &nbsp;→&nbsp;
🔐 signature gate &nbsp;→&nbsp;
<img src="docs/assets/logos/n8n.svg" height="30" width="30" alt="n8n"> n8n in <img src="docs/assets/logos/docker.svg" height="30" width="30" alt="Docker"> Docker &nbsp;→&nbsp;
<img src="docs/assets/logos/discord.svg" height="30" width="30" alt="Discord"> Discord
</p>
<p align="center">
<img src="docs/assets/logos/apple.svg" height="26" width="26" alt="Mac mini"> health check every 5 minutes &nbsp;→&nbsp;
<img src="docs/assets/logos/telegram.svg" height="26" width="26" alt="Telegram"> alerts me on Telegram
</p>

The website runs on Vercel, the backend on Convex, and sign-in on Clerk (in development mode). n8n runs in Docker on my Mac mini. The only way in from the internet is a tunnel to a small gate that checks every request's signature before n8n sees it. A health check restarts anything that stops and messages me on Telegram. In real production the demo would have its own deployment and database; for a take-home, they share one.

## Contents

1. [Tech stack](#tech-stack)
2. [Roles and what each person can do](#roles-and-what-each-person-can-do)
3. [How the interface was designed](#how-the-interface-was-designed)
4. [Architecture](#architecture)
5. [How it would go to production](#how-it-would-go-to-production)
6. [Documentation](#documentation)
7. [Environment variables](#environment-variables)
8. [Local setup](#local-setup)
9. [Security and data minimisation](#security-and-data-minimisation)

## Tech stack

| | What | Used for |
|:-:|---|---|
| <img src="docs/assets/logos/nextdotjs.svg" width="32" height="32"> | **Next.js 16** (App Router) | The web app, on Vercel |
| <img src="docs/assets/logos/react.svg" width="32" height="32"> <img src="docs/assets/logos/typescript.svg" width="32" height="32"> | **React + TypeScript** | Everything, front to back |
| <img src="docs/assets/logos/shadcnui.svg" width="32" height="32"> <img src="docs/assets/logos/tailwindcss.svg" width="32" height="32"> | **shadcn/ui + Tailwind v4** | Components and one marigold theme, light and dark |
| <img src="docs/assets/logos/clerk.svg" width="32" height="32"> | **Clerk** | Sign-in, with a token Convex checks on every call |
| <img src="docs/assets/logos/convex.svg" width="32" height="32"> | **Convex** | Database, server functions, HTTP endpoints, cron jobs, photo storage |
| <img src="docs/assets/logos/n8n.svg" width="32" height="32"> <img src="docs/assets/logos/docker.svg" width="32" height="32"> | **n8n in Docker** | Three workflows: notifications, daily reminders, errors |
| <img src="docs/assets/logos/discord.svg" width="32" height="32"> | **Discord** | Where notifications and reminders land |
| <img src="docs/assets/logos/vitest.svg" width="32" height="32"> <img src="docs/assets/logos/githubactions.svg" width="32" height="32"> | **Vitest + GitHub Actions** | 426 tests, plus typecheck, lint, secret and dependency scans on every push |
| <img src="docs/assets/logos/bun.svg" width="32" height="32"> | **bun** | Package manager and scripts |

## Roles and what each person can do

| Person | What they can do |
|---|---|
| **Visitor** (signed out) | See the landing page and a read-only list of tool names and categories. No owners or details. |
| **Neighbour** (user) | List things with real photos; edit or delete their own listings; browse everything with live availability; ask to borrow for up to 14 days; approve, decline or cancel; mark things returned; tap "Notify me" on something that's out and get an alert when it's back. |
| **Admin** | Everything a neighbour can do, plus an admin dashboard: overdue loans and stale requests first, then integration health (failed deliveries with Retry), stats, all loans, removing any listing, and marking a lender as Trusted. Admins can't act on other people's loans. |

Roles are checked on the server in every Convex function, never only in the UI. How that works: [`docs/SECURITY.md`](./docs/SECURITY.md#roles-and-access-control).

## How the interface was designed

My philosophy while designing an application is to correct the overall direction towards something the *end user* (the ICP) recognises and is familiar with. This extends to elements they see in their real life, ranging from their phone's OS to elements they see in nature and everyday life.

I also believe everyone's time is valuable, as is mine. This means showing the right information in the right place, from their first look when the app opens to the many flows and screens ahead. The Browse screen, as well as the other pages, carries this thought, with CTAs and vital information shown at their fingertips for faster decision-making (this doesn't apply to apps that want their users to stay long).

Some decisions I took for the sake of people's attention:

- **Decide from the card.** Each tool on Browse shows its photo, the lender's face and whether it's free, so you rarely need to open anything. When you do, a quick view opens with the calendar inside it, and you never lose your place in the list.
- **What needs you comes first.** Lending opens with the requests waiting for an answer, and the admin dashboard opens with overdue loans and stale requests. Everything else sits below.
- **One obvious next action.** On a loan, "Mark as returned" is the main button and the days left are the biggest thing on the row, so the eye lands on what matters before reading anything.
- **No guessing.** Blocked dates say why they're blocked ("Booked by a neighbour"), tools that are out stay visible with "Notify me", and every empty screen says what to do next.
- **Nothing hidden behind a click.** Loans are grouped into sections on one page instead of tabs, and admin health shows as coloured tiles you can read at a glance.
- **Small steps for new people.** A brand-new neighbour gets a short tour and a three-item first steps checklist, not a manual.

I believe interfaces should mimic any other life process that gets your brain into a state it's used to and comfortable with. A lot of my design principles come from observing my "self", my own patterns, and how I work when I'm on "autopilot". As a public supporter of psychedelic medicine and a believer in the effects it has on the "self", I believe I can look deeper into how a person on the other side might feel. It is one of my biggest reasons for investing 2 days into this project; working with Fluence would delight me, as I'd be able to contribute to the psychedelic medicine community :)

The full list of what I noticed, the rules I took from it and what changed is in [`docs/UI_PRINCIPLES.md`](./docs/UI_PRINCIPLES.md). The design system, tokens and contrast checks are in [`design/DESIGN.md`](./design/DESIGN.md).

## Architecture

```mermaid
flowchart LR
  Browser["Browser"] -->|"pages"| Next["Next.js on Vercel"]
  Browser <-->|"sign-in"| Clerk["Clerk"]
  Browser <-->|"live data, Clerk token"| Convex["Convex"]
  Convex -->|"signed event, from the outbox"| Gate["Signature gate"]
  Gate --> N8N["n8n in Docker"]
  N8N -->|"signed: already sent? and the result"| Convex
  Sched["Daily 09:00"] --> N8N
  N8N -->|"signed: overdue loans and reminders sent"| Convex
  N8N --> Discord["Discord"]
  N8N -.->|"on failure"| Err["Error workflow"]
  Err --> Discord
  Err -->|"signed: workflow error"| Convex
```

In plain words:

1. **Convex holds every rule:** roles, the loan's states and every check. The browser talks to it directly with the user's Clerk token.
2. **When a loan changes,** one transaction saves the loan, an audit entry and an "outbox" message for n8n, so nothing is lost if n8n is down.
3. **The outbox message is signed and sent to n8n,** retrying until n8n accepts it.
4. **n8n checks the signature, posts to Discord and reports back,** so the result shows on the loan's timeline.
5. **Every morning n8n asks Convex for overdue loans,** sends one reminder each and records each send.

More detail: [`docs/BACKEND.md`](./docs/BACKEND.md) (states, outbox, data model) and [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md) (the functions the app calls).

## How it would go to production

The brief asked for Vercel, Convex, Clerk and n8n. For production I'd **stick with AWS as the stack**, so LendLoop runs on the same platform and controls as Fluence's other products:

| Today | In production on AWS |
|---|---|
| Clerk | **Cognito**, with `user` and `admin` as groups, MFA and passkeys |
| Next.js on Vercel | **ECS Fargate** behind **CloudFront** and **WAF** |
| Convex functions and database | **API Gateway + Lambda**, and **RDS** encrypted with **KMS** |
| Photos in Convex | Private **S3** behind **CloudFront** |
| n8n on a Mac mini | **EventBridge Scheduler + SQS** for reminders and notifications (n8n is more than this needs) |
| Audit table | The app's audit trail plus **CloudTrail** |
| Discord and Telegram alerts | **CloudWatch**, **Sentry** and **Datadog** |
| Secrets in env vars | **Secrets Manager**, rotated with two keys active at once |

For the people using it: personal notifications by email or push instead of a shared channel, block and report, export and delete your data, optional location shown only as a rough distance, and payments for lenders who want to charge.

The reasoning behind each change is in [`docs/PRODUCTION_BRIEF.md`](./docs/PRODUCTION_BRIEF.md).

## Documentation

**The docs are written for you, the reviewer.** Each one answers one question in plain language and links to the code and tests behind it. If you only read two, read the privacy and security doc and the production brief.

| Start here | The question it answers | Read time |
|---|---|---|
| 📋 [**DEMO**](./docs/DEMO.md) | What can I try, and with which account? | 3 min |
| 🔒 [**PRIVACY_AND_SECURITY**](./docs/PRIVACY_AND_SECURITY.md) | How does LendLoop protect people's data and stay secure, including against AI-assisted attackers? | 10 min |
| 🚀 [**PRODUCTION_BRIEF**](./docs/PRODUCTION_BRIEF.md) | What would I change to run this for real, and why? | 8 min |
| 🎨 [**UI_PRINCIPLES**](./docs/UI_PRINCIPLES.md) | What did I notice while testing as real users, and what changed? | 6 min |

| Going deeper | The question it answers |
|---|---|
| [**BACKEND**](./docs/BACKEND.md) | How do loans move between states, and how does the outbox deliver to n8n? |
| [**SECURITY**](./docs/SECURITY.md) | Exactly how are roles, signatures, headers and errors handled? |
| [**API_CONTRACT**](./docs/API_CONTRACT.md) | Which functions does the app call, and what do they return? |
| [**SETUP**](./docs/SETUP.md) | How do I run every piece locally, step by step? |
| [**n8n README**](./n8n/README.md) | How are the workflows, credentials and the signature gate set up? |
| [**PRODUCTION**](./docs/PRODUCTION.md) | The full technical production list |
| [**DESIGN**](./design/DESIGN.md) | The design system: tokens, components and contrast checks |
| [**SPEC**](./SPEC.md) | The original brief, and my decisions where it left room |

**Where things live in the code**

| If you want to see… | Open |
|---|---|
| Auth and roles | [`convex/lib/functions.ts`](./convex/lib/functions.ts), [`convex/lib/auth.ts`](./convex/lib/auth.ts) |
| The loan's states and rules | [`convex/loans.ts`](./convex/loans.ts) |
| Signing and delivering events | [`convex/outbox.ts`](./convex/outbox.ts), [`convex/lib/hmac.ts`](./convex/lib/hmac.ts) |
| Endpoints n8n calls | [`convex/http.ts`](./convex/http.ts), [`convex/n8nEndpoints.ts`](./convex/n8nEndpoints.ts) |
| The workflows and the gate | [`n8n/workflows/`](./n8n/workflows), [`n8n/scripts/webhook-gate-handler.ts`](./n8n/scripts/webhook-gate-handler.ts) |
| The check that keeps secrets out of workflows | [`n8n/scripts/check-no-secrets.ts`](./n8n/scripts/check-no-secrets.ts) |
| Notifications and Notify me | [`convex/notifications.ts`](./convex/notifications.ts), [`convex/watches.ts`](./convex/watches.ts) |
| Admin dashboard and stats | [`convex/admin.ts`](./convex/admin.ts), [`components/screens/admin/`](./components/screens/admin) |
| Onboarding tour and search | [`components/onboarding/`](./components/onboarding), [`lib/search.ts`](./lib/search.ts) |
| Scheduled jobs | [`convex/crons.ts`](./convex/crons.ts) |
| Tests and CI | [`tests/`](./tests), [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) |

## Environment variables

Only names are listed; no values are committed. [`.env.example`](./.env.example) and [`n8n/.env.example`](./n8n/.env.example) are the source of truth, and [`docs/SETUP.md`](./docs/SETUP.md#environment-variables) explains each one.

| Where it lives | Names |
|---|---|
| `.env.local` and Vercel | `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` |
| Vercel build only | `CONVEX_DEPLOY_KEY` |
| Convex deployment | `CLERK_JWT_ISSUER_DOMAIN`, `ADMIN_EMAILS`, `APP_URL`, `N8N_REQUEST_WEBHOOK_URL`, `CONVEX_TO_N8N_HMAC_SECRET`, `N8N_TO_CONVEX_HMAC_SECRET`, `OPS_DISCORD_WEBHOOK_URL` (optional) |
| `n8n/.env` | `N8N_ENCRYPTION_KEY`, `N8N_RUNNERS_AUTH_TOKEN`, `N8N_PUBLIC_WEBHOOK_BASE`, `N8N_EDITOR_BASE_URL`, `GENERIC_TIMEZONE` |
| `n8n/.env.gate` | `GATE_HMAC_SECRET` |
| n8n credentials (not env) | The two HMAC secrets again, and the Discord webhook URLs |

## Local setup

You need bun, Docker, and free accounts for Clerk, Convex and Discord. Each step is spelled out in [`docs/SETUP.md`](./docs/SETUP.md).

1. **Install:** `bun install`
2. **Clerk:** create an app with password sign-in, and a JWT template named `convex` with the claims in [`docs/SETUP.md`](./docs/SETUP.md#local-setup).
3. **Convex:** `bunx convex login`, then `bunx convex dev` (leave it running). Set the Convex variables above with `bunx convex env set NAME value`; make each HMAC secret with `openssl rand -hex 32`.
4. **The app:** add the Clerk keys to `.env.local`, run `bun run dev` and open http://localhost:3000. A verified email listed in `ADMIN_EMAILS` makes you an admin.
5. **n8n**, with the included docker-compose file:
   ```sh
   cd n8n && cp .env.example .env   # fill N8N_ENCRYPTION_KEY and N8N_RUNNERS_AUTH_TOKEN with openssl rand -hex 32
   docker compose up -d
   docker compose exec n8n n8n import:workflow --separate --input=/workflows
   ```
6. **Wire up the workflows** at http://127.0.0.1:5678: create the four credentials, set `convexSiteUrl` in each Config node, set the error workflow and publish all three. Exact names: [`n8n/README.md`](./n8n/README.md#credentials-create-by-hand-exact-names).
7. **Expose only the webhook:** put the Convex-to-n8n secret in `n8n/.env.gate`, run `bun run gate`, put a tunnel in front of it, and set `N8N_REQUEST_WEBHOOK_URL` to `<tunnel>/webhook/lendloop/request-events`. Details: [`n8n/README.md`](./n8n/README.md#public-webhook-through-the-gate).
8. **Try it:** sign in as two users, list a tool as one and request it as the other. It shows up in Discord and on the loan's timeline. `TESTER_PASSWORD=... bun scripts/seed-demo.ts` fills in the demo neighbourhood.

Checks: `bun run test`, `typecheck`, `lint`, `check:n8n` and `build`. CI runs all five on every push.

## Security and data minimisation

Following one request from start to finish:

1. **Sign-in.** Clerk issues a token and Convex checks it on every call. A person's role comes from the database, never from the browser.
2. **Every function checks who you are.** Server functions go through shared auth helpers, and a lint rule fails CI if one skips them. Someone who isn't part of a loan gets "not found", so loan IDs can't be guessed.
3. **Signed in both directions.** Convex signs every event it sends to n8n, and n8n signs everything it sends back, with a different secret each way. The receiver checks the signature before reading anything, and a bad one gets a bare "unauthorised".
4. **Secrets stay out of the repo.** They live only in environment variables and n8n credentials. A check fails the build if an exported workflow contains one, and CI scans the whole git history.
5. **Nothing is posted twice.** Every write-back has an idempotency key, so a retry updates the same record. n8n asks Convex "already sent?" before posting.
6. **Failures are never silent.** Delivery retries for about 3 hours, then lands in a list an admin can retry. n8n's error workflow alerts an ops channel, and Convex flags anything n8n never confirmed and any day the reminders didn't run.
7. **Browser hardening.** Strict Content-Security-Policy, HSTS and anti-framing headers.

**What data leaves the app**

| Where it goes | What it carries |
|---|---|
| Public page | Tool name and category only |
| Convex → n8n | Event id and type, loan id, the recipient's first name and role, a sign-in link |
| Discord | A first name, a generic sentence and the link |

Emails, phone numbers, user IDs, notes, descriptions and dates never reach n8n or Discord. Emails aren't stored at all. Old delivery records are deleted after 30 to 180 days.

The full story, with links to the code and tests behind every claim, is in [`docs/PRIVACY_AND_SECURITY.md`](./docs/PRIVACY_AND_SECURITY.md).
