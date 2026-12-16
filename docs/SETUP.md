# Running LendLoop locally

The full, step-by-step version of the README's quickstart: local setup including n8n, every environment variable, and what the tests cover. Back to the [README](../README.md).

## Local setup

You need bun, Docker, and free accounts for Clerk, Convex and a Discord server (for a webhook URL). Use bun throughout, not npm.

1. Install dependencies.

   ```sh
   bun install
   ```

2. Create a Clerk application with email and password sign-in. Note the publishable key, the secret key and the Frontend API URL (for example `https://<slug>.clerk.accounts.dev`). Then create a JWT template named `convex` (Configure, JWT templates) with these claims:

   ```json
   { "aud": "convex", "name": "{{user.full_name}}", "given_name": "{{user.first_name}}",
     "email": "{{user.primary_email_address}}", "email_verified": "{{user.email_verified}}",
     "picture": "{{user.image_url}}" }
   ```

   The app always asks Clerk for this template (`components/providers/convex-client-provider.tsx`). The plain session token from Clerk's built-in Convex integration carries no email or name, so admin checks and display names would silently fail with it. `picture` carries the profile photo; the server ignores Clerk's generated initials avatar, and `scripts/seed-demo.ts` adds the claim to an existing template if it's missing.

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

5. Add the Clerk keys to `.env.local` (see [`.env.example`](../.env.example)): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. Then start the app in a second terminal.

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

   In the n8n UI, create four credentials with these exact names: `LendLoop HMAC Convex→n8n` and `LendLoop HMAC n8n→Convex` (Crypto, "Hmac Secret", same values as the two Convex secrets), `LendLoop Discord neighbours` and `LendLoop Discord ops` (Discord Webhook; both may use the same URL). Select them on the nodes listed in [`n8n/README.md`](../n8n/README.md).

8. Configure and publish the workflows. In the "Config" node of each of the three workflows, set `convexSiteUrl` to your `https://<deployment>.convex.site` URL (the `.site` host, not `.cloud`). In Request Notification and Overdue Reminders, set Settings, Error Workflow to "LendLoop Error Handler". Publish all three, error handler included, from the editor or with `n8n publish:workflow --id=...` followed by `docker compose restart n8n` (the commands are in `n8n/README.md`).

9. Expose the webhook. Convex cloud has to reach n8n, and n8n blocks calls to private addresses (`N8N_SSRF_PROTECTION_ENABLED=true`), so `localhost` only works for the unit tests. Never expose n8n itself. Run the webhook gate, which verifies the Convex signature and forwards only correctly signed POSTs to the one webhook path, with a 64 KB body limit and an 8 second timeout, and returns 404 for everything else. It reads the signing secret from `n8n/.env.gate` and refuses to start without it:

   ```sh
   (umask 077; printf 'GATE_HMAC_SECRET=%s\n' "$(bunx convex env get CONVEX_TO_N8N_HMAC_SECRET)" > n8n/.env.gate)
   bun run gate      # listens on 127.0.0.1:5690
   ```

   Then put a tunnel in front of the gate (cloudflared, ngrok or localhost.run) and point `N8N_REQUEST_WEBHOOK_URL` at `<tunnel>/webhook/lendloop/request-events`. Details are in [`n8n/README.md`](../n8n/README.md). In production, n8n would run on a stable host behind a WAF instead.

10. Try it. Sign in as two users, list a tool as one, request it as the other, and check the Discord channel and the loan's activity section. To see the reminder, trigger "Overdue Reminders" manually in the n8n editor with an approved loan whose end date has passed.

Deploying the web app: import the repo into Vercel and set the four Next.js variables from the table below. `CONVEX_DEPLOY_KEY` is listed in `.env.example` for a build step that deploys Convex; the `build` script in `package.json` is a plain `next build`, so the Vercel build command has to be set up for that yourself (for example `bunx convex deploy --cmd 'bun run build'`).

## Environment variables

Names only; no values are committed. [`.env.example`](../.env.example) and [`n8n/.env.example`](../n8n/.env.example) are the sources of truth.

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

## Testing

```sh
bun run test        # vitest + convex-test (not `bun test`, which is Bun's own runner)
bun run typecheck
bun run lint
bun run check:n8n
```

All four pass: `bun run test` runs 28 files and 419 tests, and typecheck, lint and `check:n8n` report no errors or warnings. GitHub Actions (`.github/workflows/ci.yml`) runs the same four checks plus `bun run build` on every push and pull request, with no secrets. The main suites in `tests/`:

| Suite | Covers |
|---|---|
| `users` | Admin bootstrap (verified emails only, case-insensitive), demotion with an audit row, unauthenticated paths, no email stored |
| `tools` | Public list returns exactly name and category and hides tools on loan; owner-only edit and delete (admins included); validation; removal cascades; availability |
| `loans` | Non-party gets NOT_FOUND, wrong party FORBIDDEN, admin cannot act on loans; date rules; overlap and races; every illegal transition; exact outbox payload keys; mention neutralising |
| `admin` | FORBIDDEN on every admin function for plain users; admin removal mid-loan; all loans; Trusted lender; activity redaction |
| `hmac` | A signature vector computed independently with `openssl`; tampered body, method, path or secret; the 300 s window; malformed headers |
| `http` | 401, 400, 413 and 405 paths; replay inside and outside the window; overdue payload; same-day suppression; idempotent upserts; key and kind binding; redaction |
| `outbox` | Signed bytes equal stored payload; retries ending delivered; 401 going dead after one attempt; attempt cap; double deliver sends once; admin retry; sweeper recovery; missed-run check; retention |
| `check-no-secrets` | Committed workflows pass; fixtures containing a Discord URL, credential data, `pinData`, a hex secret or a real `convexSiteUrl` all fail |
| `security-headers` | The CSP, frame, sniffing, referrer, permissions and HSTS headers; the Clerk host decoded from the publishable key; Convex https and wss origins; no https upgrade against a local http backend |
| `webhook-gate` | Only correctly signed POSTs to the one path pass (bad, stale and missing signatures get 401 without reaching n8n); the gate will not start without its secret; 404, 405 and 413 (by header and while streaming); upstream timeout and unreachable n8n |
| `watches`, `onboarding` | Notify me and the alert when a tool is back; in-app notifications for every loan event; the welcome, tour and checklist state, and the nightly reset of the fresh reviewer account |
| `photos`, `profile`, `stats`, `seed` | Photo type, size and reuse rules; profile photos and member-since; admin stats; the demo seed is safe to re-run |
| `n8n-workflows` | The Code nodes and workflow graph: the already-sent check before Discord, signature checks with non-ASCII text, redaction |
| UI helpers | Display-name fallbacks, avatar tones, loan next-step copy, celebrations off under reduced motion, first bookable day across timezones, search matching, tour steps |
| `smoke` | Typed env is filled in tests, an admin and a user can sign in, and the public list returns only name and category |

An end-to-end run was done locally with an anonymous local Convex backend, n8n 3.6.4 in Docker and a mock Discord server (throwaway credentials and an SSRF override, removed afterwards). It covered a request notification, the overdue reminder including same-day suppression, Discord failing with retries and write-back, bad signatures and stale timestamps, and the error handler. Results are in `docs/BACKEND.md` section 7.1. It was then run again for real: Clerk sign-in in a browser, a cloud Convex deployment, n8n in Docker behind the webhook gate and a public tunnel, and a real Discord channel. A request posted to Discord and came back to Convex as "sent" on the loan's timeline.
