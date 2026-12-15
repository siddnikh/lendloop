# What I'd change to run LendLoop in production

The take-home runs n8n in Docker on one machine and posts to a shared Discord channel. This is what I would change before real neighbours depend on it, roughly in priority order.

## Automation platform

- **n8n hosting.** Run n8n on managed infrastructure with Postgres and queue mode instead of a single container with SQLite. Back up `N8N_ENCRYPTION_KEY` in a secrets manager; without it stored credentials are lost.
- **Network exposure.** Today the only public route is a free tunnel to the local webhook gate (`n8n/README.md`), whose URL changes on restart. In production, run n8n on a stable host and keep the editor private (VPN or private network). Apply the gate's rule at the reverse proxy or WAF: only `POST /webhook/lendloop/request-events` is public, with a body limit, rate limits and, if possible, an IP allowlist for Convex egress. The HMAC check already rejects unsigned traffic, but it should not be the only layer.
- **Reminder double-sends.** If the write-back is lost after a Discord message is sent, a manual re-run can send it again. Add a claim step before sending (a signed call that marks the `reminderKey` as in progress) so the send happens at most once per key.

## Secrets and signing

- **Rotation.** Support two active secrets per direction and a key id in the signature header, so secrets can be rotated without downtime. Today rotation means changing both sides at once.
- **Secret storage.** Move Convex and Vercel secrets to a managed store with access logs, and give n8n credentials to a service identity rather than a personal account.

## Privacy and users

- **Notification channel.** Reminders go to a shared Discord channel by first name. Production should deliver to the individual (email or DM) with explicit consent and an unsubscribe path. That needs contact details, which the app deliberately does not store today, so it is a product decision as well as a build task.
- **Account deletion.** Add a Clerk `user.deleted` webhook (signed and verified) that anonymises the `users` row and related display data while keeping loan history intact.
- **Retention.** Review the current retention (delivered outbox rows 30 days, dead outbox rows 90 days, automation events 180 days, audit log kept) against the real data policy. Add an export and deletion path for a user's data.
- **Encryption.** Convex and Vercel encrypt in transit and at rest, but confirm this for the self-hosted n8n volume and its backups.

## Abuse and scale

- **Rate limiting.** Add per-user limits on listing, requesting and cancelling (for example `@convex-dev/rate-limiter`). There are fixed caps today (active listings, open requests) but no time-based limits.
- **Timezones.** "Today" and "overdue" are UTC. Use a per-neighbourhood timezone so a loan is not marked overdue hours early or late.
- **Public list.** The public list is capped at 200 tools. Paginate it and consider caching if the page gets real traffic.

## Observability and delivery

- **Logging and alerts.** Convex already posts dead deliveries, unconfirmed notifications and missed runs to the ops Discord channel when `OPS_DISCORD_WEBHOOK_URL` is set, and n8n's error workflow posts `workflow_error`. Stream Convex logs to a service such as Datadog or Axiom, and move these alerts to a paging tool with escalation rather than a chat channel.
- **CI.** `.github/workflows/ci.yml` already runs `typecheck`, `lint`, `test`, `check:n8n` and `build` on every push and pull request. Make it a required check through branch protection so merges are blocked when it fails, including the secret check.
- **Deploy.** Configure the Vercel build to deploy Convex functions with the deploy key, with separate dev and production deployments and separate n8n workflow copies and secrets for each.
- **Real end-to-end test.** The full path has only been exercised against a mock Discord, local Convex and local n8n. Run it against real Clerk, a cloud Convex deployment and the public webhook route before launch.
