<h1 align="center">LendLoop</h1>

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="design/assets/logo/primary/logo-on-dark.svg"><img src="design/assets/logo/primary/logo.svg" alt="LendLoop" height="56"></picture></p>

<p align="center"><b>Borrow what you need. Lend what you don't.</b><br>
A neighbourhood lending app for tools, appliances, party gear and more, built as the take-home for Fluence International's Full-Stack Developer role.</p>

## Walkthrough video

<!-- VIDEO: replace this comment with the walkthrough link or embed -->
*A short video of me walking through the product and the code goes here.*

## Try it live

**https://lendloop-nu.vercel.app**

Two reviewer accounts are ready, one regular user and one admin, in a neighbourhood that already has listings, requests and loans in every state. Logins and a short "things to try" checklist are in [`docs/DEMO.md`](./docs/DEMO.md). You can also sign up with any email you can read.

**How the demo is hosted:** the website is on Vercel, the backend is a Convex deployment, and sign-in is Clerk in development mode. Discord alerts go through n8n. In a real production setup the demo would run on its own deployment with its own database and separate access, so reviewer accounts never share a database with real users. Here, for a take-home, they are the same deployment.

## Contents

1. [Tech stack](#tech-stack)
2. [Screenshots](#screenshots)
3. [Roles and what each person can do](#roles-and-what-each-person-can-do)
4. [How the interface was designed](#how-the-interface-was-designed)
5. [Security and technical considerations](#security-and-technical-considerations)
6. [If this went to production](#if-this-went-to-production)
7. [All documentation](#all-documentation)

## Tech stack

| Layer | What I used |
|---|---|
| Web app | Next.js 16 (App Router), TypeScript, React, hosted on Vercel |
| UI | shadcn/ui on Tailwind v4, one marigold theme, light and dark |
| Auth | Clerk (email and password, JWT passed to Convex) |
| Backend and database | Convex: queries, mutations, scheduled jobs, file storage for photos |
| Automation | n8n (three workflows) posting to Discord, signed with HMAC both ways |
| Quality | vitest and convex-test (339 tests), typecheck, lint, a secret scan for workflows, GitHub Actions CI |
| Tooling | bun |

## Screenshots

**The app**

<p align="center">
<img src="docs/screenshots/browse-phone.png" width="23%" alt="Browse on a phone">
<img src="docs/screenshots/tool-request-phone.png" width="23%" alt="Asking to borrow on a phone">
<img src="docs/screenshots/loan-owner-phone.png" width="23%" alt="A lender reviewing a request">
<img src="docs/screenshots/requests-borrower-phone.png" width="23%" alt="A borrower's requests in dark mode">
</p>
<p align="center">
<img src="docs/screenshots/landing-desktop.png" width="49%" alt="Public landing page">
<img src="docs/screenshots/incoming-desktop.png" width="49%" alt="The Lending page with the borrower's message quoted">
</p>
<p align="center">
<img src="docs/screenshots/browse-desktop-dark.png" width="49%" alt="Browse in dark mode">
<img src="docs/screenshots/list-tool-desktop.png" width="49%" alt="Listing a tool with a live preview">
</p>

**The n8n workflows** (exported, with no secrets, in [`n8n/workflows/`](./n8n/workflows))

*Request notification.* A webhook receives a signed loan event, verifies the signature, answers 202, checks it hasn't already posted, posts to Discord and writes the result back to Convex.

<img src="docs/screenshots/n8n-request-notification.png" alt="n8n request notification workflow">

*Daily overdue reminders.* Every morning it fetches overdue loans from a signed Convex endpoint, sends one reminder each, and records each send back in Convex.

<img src="docs/screenshots/n8n-overdue-reminders.png" alt="n8n overdue reminders workflow">

*Error handler.* If either workflow fails, it alerts an ops channel and records the failure in Convex, where admins see it.

<img src="docs/screenshots/n8n-error-handler.png" alt="n8n error handler workflow">

## Roles and what each person can do

| Person | What they can do |
|---|---|
| **Visitor** (signed out) | See the landing page and a read-only list of tool names and categories. No owners or details. |
| **Neighbour** (user) | List things with real photos; edit or delete their own listings; browse everything with live availability; ask to borrow for up to 14 days; approve, decline or cancel; mark things returned; tap "Notify me" on something that's out and get an alert when it's back. |
| **Admin** | Everything a neighbour can do, plus an admin dashboard: overdue loans and stale requests first, then integration health (failed deliveries with Retry), all loans, removing any listing, and marking a lender as Trusted. Admins can't act on other people's loans. |

Roles are checked on the server in every Convex function, never only in the UI. How that works: [`docs/SECURITY.md`](./docs/SECURITY.md#roles-and-access-control).

## How the interface was designed

I started from the people, not the data model. The borrower is on a phone and wants a ladder by Saturday. The lender wants to say yes or no without reading much. The admin needs to know what needs attention.

After the first working version, I tested it hands-on as each of them and wrote down every moment I got stuck. Those 15 notes changed the product:

- **Real photos.** Owners upload their own. Until they do, a matching stock photo stands in, labelled as one.
- **Borrow without leaving Browse.** A quick-view window shows only what you need to decide, with the calendar inside it.
- **Blocked dates explain themselves.** For example "Booked by a neighbour", along with whether the owner can free the date.
- **Nothing disappears.** Tools that are out stay visible with a "Notify me" button.
- **Every empty screen says what to do next.** Every request shows clear feedback the moment it's sent.
- **The admin page leads with what needs you.** Overdue loans and stale requests come first.
- **Copy reads like a consumer app.** Warm, short, sentence case, one verb for borrowing, and never guilt-tripping about late returns.

The full list of what I noticed, the rules I took from it and what changed is in [`docs/UI_PRINCIPLES.md`](./docs/UI_PRINCIPLES.md). The design system, tokens and contrast checks are in [`design/DESIGN.md`](./design/DESIGN.md).

## Security and technical considerations

Following one request from start to finish:

1. **Sign-in.** Clerk issues a token, and Convex verifies it on every call. A user's role comes from the database, never from the browser.
2. **Every function checks who you are.** Public Convex functions go through auth builders, and a lint rule fails CI if one skips them. A user who isn't part of a loan gets "not found", so loan IDs can't be probed.
3. **The request is saved safely.** Saving the loan, its audit entry and an "outbox" row for the notification happens in one transaction. If n8n is down, nothing is lost: delivery retries with backoff, then lands in a dead-letter list that an admin can retry.
4. **Signed in both directions.** Convex signs each webhook to n8n with HMAC, and n8n signs its calls back with a separate secret. Each signature covers the timestamp, method, path and body, inside a 5-minute window.
5. **Nothing is posted twice.** Idempotency keys mean a retry or replay can't double-post to Discord.
6. **Minimal data leaves the app.** n8n gets first names and a link, not the tool or the dates. It never gets emails, IDs, notes or descriptions. Mentions like `@everyone` are neutralised.
7. **Secrets stay out of the repo.** Secrets live in Convex env and n8n credentials. A check fails the build if an exported workflow contains a secret.
8. **Browser hardening.** The app sends a strict Content-Security-Policy, HSTS and anti-framing headers.

Details: [`docs/SECURITY.md`](./docs/SECURITY.md) (roles, integration, data exposure), [`docs/BACKEND.md`](./docs/BACKEND.md) (state machine, outbox, tests) and [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md).

## If this went to production

**For the people using it**

- Personal notifications by email or push, with on/off switches and quiet hours, instead of one shared Discord channel.
- Block and report for users and listings, with a review queue for admins.
- A verified email before borrowing, with limits on brand-new accounts.
- Delete my account and data in the app, plus a privacy policy and terms.
- Privacy-safe analytics to see where requests stall, and an in-app "report a problem" button.

**Under the hood (with the AWS pieces I'd use)**

- Separate dev, staging and production, each with its own Convex deployment, a Clerk production instance and a build that fails on missing env vars.
- n8n on **ECS Fargate** with **RDS Postgres**, behind an **ALB with WAF** that exposes only the one webhook path. The editor stays private.
- Email through **SES**, with bounces and complaints coming back via **SNS**. Push through **SNS** only if a mobile app is built.
- Photos in private **S3** behind **CloudFront**. **SQS** with a dead-letter queue between the outbox and n8n, and **EventBridge Scheduler** for the daily job.
- HMAC keys in **Secrets Manager** with **KMS**, rotated with two active keys. Logs and alarms in **CloudWatch**, plus Sentry. Backups with **AWS Backup** and a restore drill.

The reasoning behind each item is in [`docs/PRODUCTION.md`](./docs/PRODUCTION.md).

## All documentation

- [`docs/DEMO.md`](./docs/DEMO.md): reviewer logins and what to try.
- [`docs/SETUP.md`](./docs/SETUP.md): running it locally, environment variables and the full test list.
- [`docs/UI_PRINCIPLES.md`](./docs/UI_PRINCIPLES.md): what I noticed while testing, and what changed.
- [`docs/SECURITY.md`](./docs/SECURITY.md): architecture, roles, integration security and data exposure.
- [`docs/BACKEND.md`](./docs/BACKEND.md): backend design, state machine, outbox and the end-to-end check.
- [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md): the Convex functions and types the frontend uses.
- [`docs/PRODUCTION.md`](./docs/PRODUCTION.md): the full production plan.
- [`n8n/README.md`](./n8n/README.md): n8n setup, credentials and the webhook gate.
- [`design/DESIGN.md`](./design/DESIGN.md): the design system.
- [`SPEC.md`](./SPEC.md): the original brief, and my decisions where it left room.
