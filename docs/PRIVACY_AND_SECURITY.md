# Privacy and security

Back to the [README](../README.md). The detailed reference (headers, error codes, retry schedule) is in [SECURITY.md](./SECURITY.md); this page is the readable version, plus what I'd do next.

I built LendLoop so that neighbours share as little as possible to borrow a drill, and so that every message between the app and n8n can be proven genuine. Everything below links to the code that does it and the test that checks it. On 16 December 2026 the full test suite passed (`bun run test`) and the workflow secret check was clean (`bun run check:n8n`).

## 1. In one minute

- **Every webhook is signed both ways.** Convex and n8n sign with HMAC-SHA256, using a different secret in each direction, and each side verifies before it reads the body.
- **No secrets in code or workflow exports.** Secrets live in Convex env vars and n8n credentials. A CI check fails the build if an exported workflow contains anything that looks like a secret.
- **Nothing is posted twice after a confirmed send.** Every write-back carries an idempotency key, and n8n asks Convex "already sent?" before it posts to Discord.
- **Failures are loud.** Deliveries retry with backoff and then go to a dead-letter queue. n8n has an error workflow, and Convex independently flags anything n8n never confirmed or a daily run that never happened.
- **The app stores no emails, addresses or phone numbers.** Neighbours see each other by first name only.
- **Discord never says who is late or what they borrowed.** Messages give a first name and a link, never a tool name, dates or "overdue".
- **Roles are checked on the server.** A lint rule blocks new Convex functions that skip the auth check, unless someone opts out on purpose, which only three public read and sign-in functions do.
- **The Mac running n8n watches itself.** A health check runs every 5 minutes, restarts what it can, and messages me on Telegram when something breaks or recovers.

## 2. The brief's four integration requirements

| Requirement | How LendLoop does it | Where | Test that proves it |
|---|---|---|---|
| Webhook payloads signed and verified, both directions | HMAC-SHA256 over timestamp, method, path and raw body, with a 300-second window and constant-time checks on both sides | [hmac.ts](../convex/lib/hmac.ts), [http.ts](../convex/http.ts) (`readVerified`), [outbox.ts](../convex/outbox.ts) (`deliver`), [request-notification.json](../n8n/workflows/request-notification.json) ("Expected HMAC", "Verify"), [webhook-gate-handler.ts](../n8n/scripts/webhook-gate-handler.ts) | [hmac.test.ts](../tests/convex/hmac.test.ts) (an openssl vector), [http.test.ts](../tests/convex/http.test.ts) ("unsigned, tampered, stale, wrong-direction and cross-endpoint requests"), [n8n-workflows.test.ts](../tests/node/n8n-workflows.test.ts) ("signature canonicalisation matches Convex byte for byte"), [webhook-gate.test.ts](../tests/node/webhook-gate.test.ts) |
| Secrets only in env vars and n8n credentials | Convex env vars and encrypted n8n credentials only; `check:n8n` fails CI if an export holds a secret | [check-no-secrets.ts](../n8n/scripts/check-no-secrets.ts), [docker-compose.yml](../n8n/docker-compose.yml), [ci.yml](../.github/workflows/ci.yml) | [check-no-secrets.test.ts](../tests/node/check-no-secrets.test.ts) ("hex secrets and a real convexSiteUrl are rejected") |
| Idempotent write-backs | Write-backs upsert on idempotency keys, and n8n asks Convex "already sent?" before posting | [automation.ts](../convex/lib/automation.ts) (`upsertAutomationEvent`), [n8nEndpoints.ts](../convex/n8nEndpoints.ts) (`notificationCheck`, `recordReminder`), [outbox.ts](../convex/outbox.ts) (`claim`) | [outbox.test.ts](../tests/convex/outbox.test.ts) ("running deliver twice for the same row sends only once"), [http.test.ts](../tests/convex/http.test.ts) ("failed then sent upgrades the record; sent then failed keeps sent", "says send until a sent write-back exists, then says skip") |
| Retries and an error workflow, never silent | Outbox retries with backoff and a dead-letter queue, n8n node retries and an error workflow, plus Convex-side checks for unconfirmed events and missed runs | [outbox.ts](../convex/outbox.ts) (`markFailed`, `sweep`), [maintenance.ts](../convex/maintenance.ts) (`missedRunCheck`, `alertOps`), [crons.ts](../convex/crons.ts), [error-handler.json](../n8n/workflows/error-handler.json) | [outbox.test.ts](../tests/convex/outbox.test.ts) ("retries 503 with backoff", "gives up after the maximum number of attempts", "a delivered row never confirmed by n8n is flagged once", "a missed run alerts once per day") |

How each one works:

- **Signing.** Convex signs in `deliver` and n8n checks in its "Expected HMAC" and "Verify" nodes. n8n signs its write-backs with Crypto nodes, and Convex checks them in `readVerified` with Web Crypto's constant-time `verify`. Both sides parse the body only after the signature passes. A small gate in front of n8n forwards one path and checks the Convex signature itself (same canonical string, same 300-second window, constant-time compare), so a forged or stale request gets a 401 at the gate and never becomes an n8n execution. n8n still checks the signature again behind it.
- **Secrets.** n8n nodes can't read `$env`, exports reference credentials by id and name only, and `.env*` files are git-ignored.
- **Idempotency.** Keys look like `notify:<eventId>` and `reminder:<loanId>:<date>`. A `sent` row is never downgraded by a late failure. The outbox row is claimed before sending, so a duplicate job does nothing.
- **Retries.** Convex makes up to 6 attempts (backoff from 30 s to 2 h, with jitter), then dead-letters and alerts ops. n8n's Discord and HTTP nodes make up to 3 tries. A failed run triggers the Error Handler workflow. Convex flags events n8n hasn't confirmed within 15 minutes and a daily run missing for 26 hours.

Three details matter more than they look:

- **The signature covers the method and the path**, so a request captured on one endpoint can't be replayed against another. Separate secrets per direction mean a leak on one side can't forge messages from the other.
- **"At most once after a confirmed send" is the honest wording.** If two n8n runs for the same event start at the same moment, both can hear "not sent yet". A lost write-back after a reminder has gone out can also cause a resend. Both cases are listed under [honest limits](#7-honest-limits).
- **The error workflow can fail too.** It keeps going if its own Discord alert or Convex write fails, so if both fail nothing comes from n8n. That is why Convex's own checks for unconfirmed events and missed runs are the real backstop: they don't depend on n8n being healthy.

## 3. Privacy by design

### What each audience can see

| Who | What they see |
|---|---|
| Visitor (signed out) | Name and category of tools that are available right now. No owners, photos of people, descriptions or ids |
| Neighbour (signed in) | Tools, descriptions and condition. Owners by first name, their profile photo if they uploaded one to their account, the month they joined ("Member since Mar 2025") and a Trusted badge. Tools on loan show "Out right now" and when they're back, never who has them or whether they're late |
| Lender and borrower | The loan, its dates and the borrower's note. The note is visible only to these two |
| Admin | Every loan with first names, profile photos and member-since months, for support and health. Not the note. Admins can't approve, decline, cancel or return someone else's loan |
| n8n (receives) | Event and loan ids, event type, the recipient's role and first name, and a link. The overdue feed gives a loan id, a reminder key, the borrower's first name and a link. Both key sets are fixed, and a test fails if one is added. No tool name, dates, days overdue, email, user id, note, description or decline reason |
| Discord (shows) | A first name, a generic line and a link. Never the tool, dates or "overdue" |

Evidence: [views.ts](../convex/lib/views.ts), [auth.ts](../convex/lib/auth.ts) (`requireLoanParty` returns "not found" to non-parties, so loan ids can't be probed), and the tests "admin listAllLoans sees others' loans with names and no note" in [admin.test.ts](../tests/convex/admin.test.ts) and the payload key check in [loans.test.ts](../tests/convex/loans.test.ts).

### What the app never stores

- **No email.** Clerk handles sign-in and holds the email. Convex reads it from the sign-in token only to decide whether someone is an admin, and never saves it ("the users row stores no email" in [users.test.ts](../tests/convex/users.test.ts)).
- **No address or phone number.** The approved-loan screen says "use your request note to agree a time" instead of asking for one.
- **Only an uploaded profile photo, never a generated one.** The users row keeps the URL of the photo someone uploaded to their account (from the sign-in token's `picture` claim), so neighbours can recognise each other. Clerk's generated initials avatar and any URL not on `img.clerk.com` are dropped on the server ([profile.ts](../convex/lib/profile.ts), tested in [profile.test.ts](../tests/convex/profile.test.ts)). Removing the photo in your account clears it at your next sign-in. The image is loaded with no referrer, and the CSP allows images only from the app, Convex storage and `img.clerk.com`.
- **No precise location.** The browser's location access is turned off in the `Permissions-Policy` header.

### How long things are kept

A daily cron in [maintenance.ts](../convex/maintenance.ts) deletes delivered webhook rows after 30 days, failed ones after 90, automation events after 180, and photo-upload grants after a day. n8n prunes its execution history after 14 days. The audit log is kept on purpose, because it's the record of who changed what.

### Copy that protects people

- **"Out right now" instead of "overdue"** for everyone except the two people on the loan. Being late is between them.
- **Discord messages never name the tool.** Discord is a shared channel, so "a tool you asked about is free again" doesn't reveal who wants what. Reminders say "there's news on one of your loans" rather than "you're 3 days late with the drill" ([n8n-workflows.test.ts](../tests/node/n8n-workflows.test.ts): "the reminder does not reveal the tool, dates or days overdue").
- **Text going to Discord is neutralised.** `@`, `<`, links and markdown are swapped for inert lookalikes, so a tool called `@everyone` can't ping a channel ([sanitize.ts](../convex/lib/sanitize.ts)).
- **Error text is redacted before it's stored.** URLs become `[url]` and long token-like strings become `[redacted]`, because a Discord webhook URL contains its own secret.

### The planned location feature

"Near me" is the obvious next feature, and distance features have a bad history. Researchers located Tinder users to about 100 feet [through an API that returned exact distances](https://www.prnewswire.com/news-releases/include-security-identifies-major-vulnerability-in-tinder-online-dating-app-246181731.html). [Bumble rounded distances only at the end](http://robertheaton.com/bumble-vulnerability/), so three fake positions still found a person in seconds. [Pen Test Partners tracked about 10 million users](https://www.pentestpartners.com/security-blog/dating-apps-that-track-users-from-home-to-work-and-everywhere-in-between/) of Grindr and others "from home to work". When Hornet added random noise to its distances, [Check Point averaged the noise away to about 10 m](https://research.checkpoint.com/2024/the-illusion-of-privacy-geolocation-risks-in-modern-dating-apps/). KU Leuven showed that even a ["within X km" filter leaks location](https://techcrunch.com/2024/07/31/bumble-and-hinge-allowed-stalkers-to-pinpoint-users-locations-down-to-2-meters-researchers-say/) with no distance shown at all.

So the rules, building on [PRODUCTION_BRIEF.md §6](./PRODUCTION_BRIEF.md#6-location-whos-near-you-privately), are:

1. **Off by default.** The browser asks only when someone taps "Show what's near me". The `Permissions-Policy` header would change from `geolocation=()` to `geolocation=(self)`, and only then.
2. **Snap before storing.** Store a grid cell, never the point. An [H3 cell at resolution 8](https://h3geo.org/docs/core-library/restable/) has edges of about 530 m. The exact point is thrown away in the browser and never reaches Convex.
3. **Distance between cells, shown as a band.** Compute the distance between cell centres, then show "under 1 km" or "1 to 3 km". This is Heaton's fix: the exact location never enters the calculation, and a fixed grid gives the same answer every time, so there's nothing to average. No random noise. Sorting by distance and any "within X km" filter use the same cell distance, because result order and filters leak location too.
4. **Rate-limit distance queries.** Limit how often anyone can change their own location and how many distance lookups they can make, per user and per IP. Flag accounts whose location jumps around, which is the signature of a trilateration script.
5. **Settings you control.** Show my distance: on, approximate, or off. Hide me from "near me". Clear my location. Each takes effect immediately.
6. **Never leaves the core app.** Location is never sent to n8n, Discord, analytics or logs, and it's deleted with the account. Exact pickup details are shared only between the lender and an approved borrower.

## 4. Security across the request flow

1. **Browser.** An allowlist Content-Security-Policy permits only the app, Clerk and Convex. Framing is blocked, and there's HSTS, `nosniff` and a strict referrer policy ([next.config.ts](../next.config.ts), tested in [security-headers.test.ts](../tests/node/security-headers.test.ts)).
2. **Next.js.** [proxy.ts](../proxy.ts) runs Clerk middleware on app routes and only redirects within the same origin. This is a convenience layer; it isn't the access control.
3. **Convex.** Every public function is built with `userQuery`, `userMutation`, `adminQuery` or `adminMutation` ([functions.ts](../convex/lib/functions.ts)), which load the user and role from the database on every call. An ESLint `no-restricted-imports` rule in [eslint.config.mjs](../eslint.config.mjs) blocks the raw builders inside `convex/`. The only deliberate exceptions, each marked with a lint-disable comment, are `tools.listPublic`, `users.me` and `users.ensureCurrent`. Admin needs a *verified* email in `ADMIN_EMAILS`, and removing the address revokes admin on the next call.
4. **Inputs.** Text is cleaned and length-checked. Photos must be JPEG, PNG, WebP, GIF or AVIF (no SVG, since it can carry script) and under 5 MB, a photo can't be reused across listings, and each person can get 20 upload URLs an hour ([photos.ts](../convex/lib/photos.ts)). Fixed caps stop runaway use: 50 active listings, 10 open requests and 100 watches per person.
5. **Webhook endpoints.** JSON only, 16 KB maximum, strict zod schemas, no CORS, and `OPTIONS` refused. Failures return a bare 401 and log only the reason, never the body or the signature.
6. **n8n.** It runs in Docker with a pinned image digest, all Linux capabilities dropped, `no-new-privileges`, resource limits, the editor bound to localhost, SSRF protection on, and code running in separate task runners. Only one path is public, through the gate.

## 5. Operations

- **Health check every 5 minutes** on the Mac mini that runs n8n. It checks that Docker is up, n8n's `/healthz` answers, and the webhook gate refuses an unsigned request with 401, both locally and through the public tunnel. It also checks free disk and memory.
- **It repairs before it alerts.** It starts Docker if it's down, brings the n8n stack back up, and restarts the gate or tunnel service. Then it checks again.
- **Telegram alerts only on change.** A red message when something breaks, a green one when it's back, and one daily summary at 09:00. Its secrets live in an untracked local file, outside the repo.
- **Auto-restart everywhere.** The containers use `restart: unless-stopped` with a Docker health check. The gate and tunnel run as supervised background services that restart if they exit.
- **CI on every push and pull request** ([ci.yml](../.github/workflows/ci.yml)): typecheck, lint (including the auth-builder rule), the full test suite, the workflow secret check, and a production build. Two more jobs run [gitleaks](https://github.com/gitleaks/gitleaks) over the whole git history and [osv-scanner](https://github.com/google/osv-scanner) over `bun.lock`; both are release binaries checked against a pinned SHA-256. Every action is pinned to a full commit SHA with its version in a comment, checkout doesn't keep the token, dependencies install from the lockfile, and the workflow token is read-only. [Dependabot](../.github/dependabot.yml) opens weekly update PRs for packages, actions and the n8n image, after a 5-day cooldown.
- **In-app health.** Admins see dead deliveries, unconfirmed notifications and missed runs on the health page, and can retry them. When `OPS_DISCORD_WEBHOOK_URL` is set, the same events go straight from Convex to an ops channel.

## 6. Defending against AI-assisted attackers

### What's changing

- **Attacks are being run by agents.** In September 2025 Anthropic disrupted a state-sponsored campaign in which [an AI agent did 80–90% of the intrusion work](https://www.anthropic.com/news/disrupting-AI-espionage) (reconnaissance, exploit writing, credential harvesting) against about 30 targets. Its [August 2025 report](https://www.anthropic.com/news/detecting-countering-misuse-aug-2025) describes one person extorting about 17 organisations with an agent's help.
- **Malware now calls models while it runs**, and there are markets selling AI phishing kits and deepfakes that pass identity checks ([Google Threat Intelligence, November 2025](https://cloud.google.com/blog/topics/threat-intelligence/threat-actor-usage-of-ai-tools)). OpenAI's view, after disrupting more than 40 networks, is that this mostly [makes existing attacks faster rather than new](https://openai.com/global-affairs/disrupting-malicious-uses-of-ai-october-2025/). Faster is the problem for a small team.
- **The gap between a public bug and an exploit is shrinking.** A GPT-4 agent [exploited 87% of a set of one-day vulnerabilities](https://arxiv.org/abs/2404.08144) when given the CVE text. At DARPA's AI Cyber Challenge, autonomous systems [found 54 of 63 planted bugs](https://www.darpa.mil/news/2025/aixcc-results). Patching within days is no longer optional.
- **Logins and sign-ups are bot territory.** Cloudflare found [41% of successful human logins use leaked passwords, and bots make 95% of those attempts](https://blog.cloudflare.com/password-reuse-rampant-half-user-logins-compromised). Imperva puts [automated traffic at 51% of the web](https://www.imperva.com/blog/2025-imperva-bad-bot-report-how-ai-is-supercharging-the-bot-threat/). Fake-account farms are their own threat class ([OWASP OAT-019](https://owasp.org/www-project-automated-threats-to-web-applications/assets/oats/EN/OAT-019_Account_Creation.html)).
- **The supply chain is the soft spot.** The [chalk and debug compromise](https://semgrep.dev/blog/2025/chalk-debug-and-color-on-npm-compromised-in-new-supply-chain-attack) and the [Shai-Hulud worm](https://securitylabs.datadoghq.com/articles/shai-hulud-2.0-npm-worm/) pushed malicious versions of popular npm packages. AI coding tools also [invent package names](https://arxiv.org/abs/2406.10279), at least 5% of the time for commercial models, and attackers register those names ("slopsquatting").

### What LendLoop already does that helps

- **Machine-to-machine trust is cryptographic, not network-based.** An agent that finds the tunnel URL can reach one path only. Requests without a valid signature get a bare 401 at the gate, before n8n sees them, and errors never explain why.
- **There's little worth scraping or stealing.** No emails, phones, addresses or locations are stored, and the public page shows names and categories only.
- **Authorisation can't be forgotten.** The lint rule and server-side builders mean a quickly written new endpoint still checks the caller. Non-parties get "not found", so ids can't be enumerated.
- **Caps limit what one account can do**: listings, open requests, watches and photo uploads.
- **Builds are reproducible.** `bun install --frozen-lockfile` in CI, and pinned Docker image digests for n8n.
- **The CSP already allows Clerk's bot protection and Cloudflare Turnstile**, so switching them on doesn't need a policy change.

### What I'd add, in order

1. **Bot protection on sign-up, then passkeys.** Turn on [Clerk's sign-up challenge](https://clerk.com/docs/guides/protect/bot-protection) (Turnstile) on the production instance. Then offer passkeys, because a passkey has no password to stuff or phish. [FIDO warns](https://fidoalliance.org/passkeys/) that a phishable fallback keeps the risk, so email-link sign-in should be limited once passkeys are in.
2. **Time-based rate limits.** Use [Convex's rate-limiter component](https://www.convex.dev/components/rate-limiter) per user on listing, requesting, cancelling, watching and search, and [Vercel's WAF rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) per IP on public pages and sign-up.
3. **More supply-chain checks in CI.** Actions are now SHA-pinned, gitleaks and osv-scanner run on every push, and Dependabot opens updates after a cooldown. Next: [Socket](https://github.com/SocketDev/socket-cli) on dependency changes to catch malicious rather than merely vulnerable packages, blocking install scripts by default, and checking that any package an AI assistant suggests actually exists before installing it.
4. **Static analysis and branch protection.** [CodeQL](https://github.com/github/codeql-action) or [Semgrep](https://github.com/semgrep/semgrep) on pull requests, with CI as a required check, signed commits, and [OpenSSF Scorecard](https://github.com/ossf/scorecard) to keep the repo's hygiene honest.
5. **Abuse heuristics for a marketplace.** Lower limits for brand-new accounts, a verified email before borrowing, and flags for patterns such as many accounts from one network, bursts of near-identical listings, or requests sent to every lender at once. Add report and block, with an admin review queue.
6. **Harden the webhook edge.** Put a WAF in front of n8n that allows one path, enforces a body limit and rate limit, and allowlists Convex's egress if possible. Add a nonce cache to close the replay window (it needs response caching first, see [honest limits](#7-honest-limits)), and a key id in the signature header so secrets can be rotated without downtime.
7. **Anomaly alerts.** Alert on spikes in 401s from the webhook endpoints, failed sign-ins, `LIMIT` errors and new-account sign-ups. These are the signals an automated attacker produces.
8. **Use AI on ourselves.** Run an AI security review on pull requests (for example [Anthropic's security review action](https://github.com/anthropics/claude-code-security-review), on trusted PRs only, since it isn't hardened against prompt injection). Point an agent at a staging deployment as a red team, and use AI-written fuzz targets, the approach [Google's OSS-Fuzz](https://security.googleblog.com/2024/11/leveling-up-fuzzing-finding-more.html) used to find 26 new bugs.
9. **If LendLoop ever gets AI features** (such as "describe your tool" or chat), design against the [OWASP Top 10 for LLM applications](https://genai.owasp.org/resource/owasp-top-10-for-llm-applications-2025/), keep the model away from other people's data and tools, and red-team prompts with [promptfoo](https://github.com/promptfoo/promptfoo) or [garak](https://github.com/NVIDIA/garak) in CI.

## 7. Honest limits

These are known and deliberate for a take-home. Each one has a fix noted above or in [PRODUCTION.md](./PRODUCTION.md).

- **The demo shares one deployment.** Reviewer accounts and anyone who signs up use the same Convex database, and Clerk runs as a development instance.
- **n8n runs on a Mac mini behind a free tunnel** whose URL changes on restart. The health check catches that, but it's one machine.
- **The replay window has no nonce.** POSTs are idempotent, so replaying one changes nothing. A replayed overdue GET would return the same first names and links again, but only to someone who captured it from inside TLS. I looked at adding a nonce cache and left it out: n8n's HTTP nodes retry up to 3 times with the same signed headers, because signing happens in the node before. If Convex handled the first attempt but the response was lost, a nonce cache would answer the retry with 401 and turn a recorded write-back into a reported failure. Doing it properly means storing each response and replaying it for a repeated nonce, which is more than this window is worth today.
- **Some duplicate sends are possible.** Two simultaneous n8n runs of one event, or a reminder whose write-back is lost, could post twice. A claim step before sending would fix both.
- **The error workflow can't report its own failure.** If its Discord alert and its Convex write both fail, n8n stays quiet. Convex's unconfirmed and missed-run checks still catch the effect.
- **Old outbox rows still hold a tool name and dates.** n8n no longer receives either, but rows written before that change keep them until retention deletes them (30 days for delivered, 90 for dead). A retry or resend of one of those rows would still carry them.
- **The gate's copy of the signing secret is a plain file.** It reads `CONVEX_TO_N8N_HMAC_SECRET` from `n8n/.env.gate` on the Mac mini, git-ignored and readable only by my user, next to n8n's own encrypted copy. A secrets manager is the production answer.
- **Rate limits are caps, not time-based.** Only photo uploads are limited per hour, and there's no per-IP limit anywhere.
- **The CSP keeps `'unsafe-inline'` for scripts**, because every page has a prerendered shell that can't carry a per-request nonce.
- **Secret rotation means changing both sides at once.** There's no key id or second active key yet.
- **CI isn't a required check yet.** It now pins actions by SHA and scans for secrets and vulnerable dependencies, but nothing blocks a merge when it fails until branch protection makes it required.
- **Passkeys aren't offered, and sign-up bot protection isn't verified.** The CSP already allows Clerk's challenge, but I haven't confirmed it's enforced on the development instance. Turning it on in production is step one in the list above.
