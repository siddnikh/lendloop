# What I'd change to run LendLoop in production

The take-home runs n8n in Docker on one machine and posts to a shared Discord channel. This is what I would change before real neighbours depend on it, roughly in priority order.

## Automation platform

- **n8n hosting.** Run n8n on managed infrastructure with Postgres and queue mode instead of a single container with SQLite. Back up `N8N_ENCRYPTION_KEY` in a secrets manager; without it stored credentials are lost.
- **Network exposure.** Keep the editor private (tailnet or VPN). Put the public `/webhook` path behind a WAF with rate limits and, if possible, an IP allowlist for Convex egress. The HMAC check already rejects unsigned traffic, but it should not be the only layer.
- **Reminder double-sends.** If the write-back is lost after a Discord message is sent, a manual re-run can send it again. Add a claim step before sending (a signed call that marks the `reminderKey` as in progress) so the send happens at most once per key.

## Secrets and signing

- **Rotation.** Support two active secrets per direction and a key id in the signature header, so secrets can be rotated without downtime. Today rotation means changing both sides at once.
- **Secret storage.** Move Convex and Vercel secrets to a managed store with access logs, and give n8n credentials to a service identity rather than a personal account.

## Privacy and users

- **Notification channel.** Reminders go to a shared Discord channel by first name. Production should deliver to the individual (email or DM) with explicit consent and an unsubscribe path. That needs contact details, which the app deliberately does not store today, so it is a product decision as well as a build task.
- **Account deletion.** Add a Clerk `user.deleted` webhook (signed and verified) that anonymises the `users` row and related display data while keeping loan history intact.
- **Retention.** Review the current retention (outbox 30 days, automation events 180 days, audit log kept) against the real data policy. Add an export and deletion path for a user's data.
- **Encryption.** Convex and Vercel encrypt in transit and at rest, but confirm this for the self-hosted n8n volume and its backups.

## Abuse and scale

- **Rate limiting.** Add per-user limits on listing, requesting and cancelling (for example `@convex-dev/rate-limiter`). There are fixed caps today (active listings, open requests) but no time-based limits.
- **Timezones.** "Today" and "overdue" are UTC. Use a per-neighbourhood timezone so a loan is not marked overdue hours early or late.
- **Public list.** The public list is capped at 200 tools. Paginate it and consider caching if the page gets real traffic.

## Observability and delivery

- **Logging and alerts.** Stream Convex logs to a service such as Datadog or Axiom, and alert on dead outbox rows, `missed_run` and `workflow_error` events instead of relying on someone opening the admin health page.
- **CI.** Add a pipeline that runs `bun run test`, `typecheck`, `lint` and `check:n8n` on every pull request, and blocks merges when the secret check fails.
- **Deploy.** Configure the Vercel build to deploy Convex functions with the deploy key, with separate dev and production deployments and separate n8n workflow copies and secrets for each.
- **Real end-to-end test.** The full path has only been exercised against a mock Discord, local Convex and local n8n. Run it against real Clerk, a cloud Convex deployment and the public webhook route before launch.
