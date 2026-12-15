# LendLoop: backend and automation plan

This plan covers the Convex backend, Clerk auth, the Convex and n8n integration, the n8n workflows, local and production topology, and the split of work between a backend track and a frontend track. It builds on `SPEC.md` (sections 1 to 8 are the employer's requirements, section 9 holds our decisions). No code has been written yet.

Versions checked on 2026-12-15 (npm registry and Docker Hub): `convex` 1.51.2, `@clerk/nextjs` 7.15.0, `next` 16.5.1, `convex-test` 0.0.76, `n8nio/n8n` and `n8nio/runners` 3.6.4 (the `stable` tag; 3.7.0 is newer but not yet `stable`). Pin these exact versions.

## 0. Places where current docs differ from what you might expect

Read these first. Each one changes how something is built, and naming them in the README shows the reviewers the setup was checked against current docs.

1. **Use Clerk's Convex integration, not a hand-made JWT template.** In the Clerk dashboard, activate the Convex integration. `ConvexProviderWithClerk` (convex 1.51.2) checks `sessionClaims.aud === "convex"` and fetches the plain session token. It only falls back to `getToken({ template: "convex" })` when that claim is missing. A JWT template named `convex` still works as a legacy path, but it is not the main route.
2. **Declare Convex env vars in `convex/convex.config.ts`** with `defineApp({ env: { ... } })`. Read them through the typed `env` export from `./_generated/server`. A deploy then fails early when a variable is missing. `auth.config.ts` reads `env.CLERK_JWT_ISSUER_DOMAIN` and uses `applicationID: "convex"`.
3. **Next 16 names the Clerk file `proxy.ts`, not `middleware.ts`.** Clerk has deprecated `createRouteMatcher()` in favour of resource-based checks. We use plain `clerkMiddleware()` with Clerk's documented matcher (including `/__clerk/(.*)`), plus `await auth.protect()` in the signed-in layout. The real enforcement is in Convex anyway.
4. **n8n 2.0 and later run Code nodes in task runners. `N8N_BLOCK_ENV_ACCESS_IN_NODE` now defaults to `true`, and internal runner mode is deprecated from 3.0.** In external mode, `NODE_FUNCTION_ALLOW_BUILTIN=crypto` does nothing on the main n8n container. It has to go in `env-overrides` of a launcher config mounted at `/etc/n8n-task-runners.json` in the `n8nio/runners` container. Our design avoids needing it: the built-in **Crypto node** computes the HMAC with its secret taken from an n8n **Crypto credential** (the Hmac Secret field). A Code node then compares signatures in constant time with plain JavaScript and no imports. See section 6.5.
5. **Convex scheduled actions run at most once and are never retried automatically.** Retries for the Convex to n8n call therefore have to come from our own outbox and backoff loop (section 5.2). Scheduled mutations, by contrast, run exactly once.
6. **n8n has opt-in SSRF protection** (`N8N_SSRF_PROTECTION_ENABLED`, available from 2.12). Its default block list includes private ranges, loopback, and `100.64.0.0/10`, which is Tailscale's address range. Our topology only has n8n call public `*.convex.site` and `discord.com` URLs, so we can turn it on with no allowlist.
7. **`convex-test` needs Vitest** (with `@edge-runtime/vm`). Run it as `bun run test`, which calls `vitest`. Running `bun test` would use Bun's own test runner, which convex-test does not support.

## 1. Repo layout

One Next.js App Router repository, using bun.

```
lendloop/
  app/                        # Track B. Next 16 App Router pages
    (public)/page.tsx         #   signed-out landing page + public tool list
    (app)/layout.tsx          #   signed-in shell; calls auth.protect()
    (app)/tools/...           #   all tools, tool detail, my listings
    (app)/loans/...           #   my requests, incoming requests, loan detail
    (app)/admin/...           #   admin: all loans, lenders, integration health
    layout.tsx                #   <ClerkProvider><ConvexClientProvider>
  components/                 # Track B. shadcn/ui + app components
    providers/convex-client-provider.tsx
  lib/                        # Track B. client utils (date formatting, labels)
  proxy.ts                    # Track B. clerkMiddleware()
  convex/                     # Track A
    convex.config.ts          #   defineApp({ env }) (declares env vars)
    auth.config.ts            #   Clerk issuer + applicationID "convex"
    schema.ts
    http.ts                   #   httpRouter: /n8n/* endpoints
    crons.ts                  #   outbox sweeper, missed-run check, retention
    users.ts  tools.ts  loans.ts  admin.ts  activity.ts
    outbox.ts                 #   internal: enqueue, deliver, mark*, sweep
    n8nEndpoints.ts           #   internal queries/mutations the httpActions call
    lib/
      functions.ts            #   userQuery/userMutation/adminQuery/adminMutation builders
      auth.ts                 #   requireUser, requireAdmin, requireToolOwner, requireLoanParty
      errors.ts               #   appError(code, message) → ConvexError
      dates.ts                #   ISO date parsing, todayUtc(), overlap()
      hmac.ts                 #   sign/verify (Web Crypto), canonical string
      contracts.ts            #   zod schemas for n8n request/response bodies
      sanitize.ts             #   text cleanup for outbound payloads
      audit.ts                #   writeAudit(ctx, ...)
      views.ts                #   toLoanView, toToolView (shape for clients)
    *.test.ts                 #   convex-test suites (colocated)
  n8n/                        # Track A
    docker-compose.yml
    .env.example              #   names only
    n8n-task-runners.json     #   launcher config (only if a builtin is ever needed)
    workflows/
      prod/  request-notification.json  overdue-reminders.json  error-handler.json
      dev/   (same three, webhook path lendloop-dev/…; see section 7.2)
    README.md                 #   import/export, credentials to create by hand
  scripts/
    check-n8n-exports.ts      # Track A. fails if workflow JSON contains secrets
  docs/
    backend/                  # Track A: architecture.md, security.md, integration.md
    frontend/                 # Track B
  .github/workflows/ci.yml    # typecheck, lint, vitest, check-n8n-exports
  vitest.config.ts
  README.md
```

Frontend code talks to Convex only through `api.*` from `convex/_generated/api`. There is no Next.js API layer, because Convex is the API. The user's general `api/<area>.ts` convention maps onto `convex/<area>.ts` here.

## 2. Convex data model (`convex/schema.ts`)

Conventions used throughout:
- Dates of a loan are calendar dates stored as `"YYYY-MM-DD"` strings and compared as strings. "Today" is the current UTC date (production note: a per-neighbourhood timezone).
- Timestamps are epoch milliseconds (`number`).
- Every table that changes state has an actor and a time, for auditability.

### 2.1 `users`

| Field | Type | Notes |
|---|---|---|
| `tokenIdentifier` | string | From `ctx.auth.getUserIdentity()`. It combines issuer and subject, so it is the stable key. |
| `clerkUserId` | string | `identity.subject`, kept for support and debugging. |
| `firstName` | string | `identity.givenName`, else `"Neighbour"`. Capped at 40 characters. The only personal detail ever shown to other users. |
| `role` | `"admin" \| "user"` | Server-side only. Set during upsert (section 4.3). |
| `trustedLender` | boolean | Default false. |
| `trustedLenderSetBy` | `Id<"users">?` | Admin who set it. |
| `trustedLenderSetAt` | number? | |
| `createdAt`, `lastSeenAt` | number | |

Indexes: `by_tokenIdentifier ["tokenIdentifier"]`, `by_role ["role"]`.

**Data minimisation:** we do **not** store the email address. It is read from the verified token only at upsert time, to decide the admin role, and is then dropped. Discord delivery does not need it.

### 2.2 `tools`

| Field | Type | Notes |
|---|---|---|
| `ownerId` | `Id<"users">` | |
| `name` | string | 2 to 60 characters, trimmed, control characters removed. |
| `category` | union | `"power_tools" \| "hand_tools" \| "garden" \| "kitchen" \| "camping" \| "cleaning" \| "other"` |
| `condition` | union | `"like_new" \| "good" \| "fair" \| "worn"` |
| `description` | string | Up to 500 characters. |
| `listingStatus` | `"active" \| "removed"` | Soft delete, so loans keep their history. |
| `removedAt`, `removedBy`, `removalReason` | optional | `removalReason`: `"owner_deleted" \| "admin_removed"`, plus an optional admin note of up to 200 characters. |
| `createdAt`, `updatedAt` | number | |

Indexes: `by_owner ["ownerId", "listingStatus"]`, `by_status_category ["listingStatus", "category"]`.

### 2.3 `loans` (one table for requests and loans)

A loan request and the loan it becomes are the same record moving through a state machine. One table avoids copying rows and keeps a single audit trail per borrowing.

| Field | Type | Notes |
|---|---|---|
| `toolId` | `Id<"tools">` | |
| `ownerId` | `Id<"users">` | Copied from the tool when the request is made, for indexing and authorization. Never changes. |
| `borrowerId` | `Id<"users">` | |
| `startDate`, `endDate` | string | `YYYY-MM-DD`, inclusive. |
| `note` | string? | Borrower's note to the owner, up to 280 characters. **Never sent to n8n.** |
| `status` | `"requested" \| "approved" \| "declined" \| "cancelled" \| "returned"` | |
| `requestedAt` | number | |
| `decidedAt`, `decidedBy` | optional | Approve or decline. |
| `declineReason` | string? | Up to 200 characters, shown to the borrower. |
| `cancelledAt`, `cancelledBy`, `cancelReason` | optional | `cancelReason`: `"borrower" \| "listing_removed"` |
| `returnedAt`, `returnedBy` | optional | |

Indexes: `by_borrower ["borrowerId", "status"]`, `by_owner ["ownerId", "status"]`, `by_tool ["toolId", "status"]`, `by_status_endDate ["status", "endDate"]` (used for overdue).

Derived values, computed when read and never stored: `isOverdue = status === "approved" && endDate < todayUtc()`, and tool `availability`.

### 2.4 `automationEvents` (the activity log behind "Reminder sent 2 days ago")

| Field | Type | Notes |
|---|---|---|
| `idempotencyKey` | string | Unique. See section 5.4. |
| `kind` | `"notification" \| "reminder" \| "workflow_error" \| "delivery_failure" \| "missed_run"` | |
| `status` | `"sent" \| "failed"` | |
| `channel` | `"discord" \| "n8n" \| "convex"` | |
| `loanId` | `Id<"loans">?` | |
| `eventId` | string? | Outbox event this relates to. |
| `n8nExecutionId` | string? | Cross-reference to the n8n execution log. |
| `workflow` | string? | |
| `detail` | string? | Up to 300 characters, redacted (URLs and long tokens removed) and sanitised. Shown to **admins only**. |
| `occurredAt`, `updatedAt` | number | |

Indexes: `by_idempotencyKey ["idempotencyKey"]`, `by_loan ["loanId", "occurredAt"]`, `by_kind_status ["kind", "status", "occurredAt"]`.

### 2.5 `webhookOutbox` (Convex to n8n deliveries)

| Field | Type | Notes |
|---|---|---|
| `eventId` | string | `crypto.randomUUID()`. Also used for deduplication in n8n. |
| `eventType` | `"loan.requested" \| "loan.approved" \| "loan.declined" \| "loan.cancelled" \| "loan.returned"` | |
| `loanId` | `Id<"loans">` | |
| `payload` | typed object | The exact minimal payload from section 5.3. Stored, so every retry sends the same content. |
| `status` | `"pending" \| "delivering" \| "delivered" \| "dead"` | |
| `attempts` | number | |
| `nextAttemptAt` | number | |
| `lastHttpStatus` | number? | |
| `lastError` | string? | Up to 300 characters. |
| `createdAt`, `updatedAt`, `deliveredAt?` | number | |

Indexes: `by_eventId ["eventId"]`, `by_status_next ["status", "nextAttemptAt"]`.

### 2.6 `auditLog` (append-only)

Fields: `actorId: Id<"users"> | null` (null means the system or n8n), `action` (for example `"tool.create"`, `"tool.admin_remove"`, `"loan.approve"`, `"user.set_trusted"`, `"user.role_sync"`), `targetTable`, `targetId`, `details` (a small object with no free text from users), `at`.
Indexes: `by_target ["targetTable", "targetId", "at"]`, `by_actor ["actorId", "at"]`.
No public function can write to it except through `writeAudit` inside mutations. There is no update or delete function.

### 2.7 `integrationState` (a single row)

`lastOverdueFetchAt?: number`. The missed-run cron uses it (section 5.6).

### 2.8 What the public query returns

`tools.listPublic` returns `Array<{ name: string; category: Category }>`. It includes only `listingStatus === "active"` tools that are not out on loan today. It returns no id, no owner, no condition, no description, no availability dates. It is capped at 200 rows, newest first. Because there is no id, signed-out visitors cannot list tools and then probe them one by one.

## 3. Convex functions

### 3.1 Function builders and helpers (`convex/lib/functions.ts`, `convex/lib/auth.ts`)

We use `customQuery` and `customMutation` from `convex-helpers` to make four builders. Every public function except `tools.listPublic`, `users.ensureCurrent` and `users.me` must use one of them, and a lint rule (`no-restricted-imports` on `query`/`mutation` from `_generated/server` outside `lib/functions.ts` and the three exceptions) enforces that.

- `userQuery` / `userMutation`: call `requireUser(ctx)` and add `ctx.user` (the `users` document).
- `adminQuery` / `adminMutation`: call `requireAdmin(ctx)`.

Helpers:

```ts
requireIdentity(ctx): UserIdentity
  // identity = await ctx.auth.getUserIdentity(); if null → UNAUTHENTICATED
requireUser(ctx): Doc<"users">
  // look up by_tokenIdentifier; if missing → UNAUTHENTICATED "Finish signing in and try again."
  // (users.ensureCurrent creates the row; queries never create rows)
requireAdmin(ctx): Doc<"users">
  // user.role !== "admin" → FORBIDDEN "Admins only."
requireToolOwner(ctx, toolId): { user, tool }
  // tool missing or removed → NOT_FOUND; tool.ownerId !== user._id → FORBIDDEN "You can only change your own listings."
requireLoanParty(ctx, loanId, allowed: ("owner"|"borrower")[]): { user, loan, as }
  // loan missing → NOT_FOUND
  // user is neither party (and not admin on a read path) → NOT_FOUND (do not reveal it exists)
  // user is a party but not in `allowed` → FORBIDDEN with an action-specific message
```

The role is **always read from the `users` row in the database** and never from the token, the client, or arguments.

### 3.2 Errors (`convex/lib/errors.ts`)

`throw new ConvexError({ code, message })`. `code` is one of `UNAUTHENTICATED | FORBIDDEN | NOT_FOUND | INVALID_INPUT | CONFLICT | LIMIT`. `message` is a sentence safe to show the user. The frontend shows `error.data.message` in a toast. Any error that is not a `ConvexError` is shown as "Something went wrong. Please try again." Convex hides server error details from clients in production.

### 3.3 `users.ts`

| Function | Type | Args | Who | Behaviour |
|---|---|---|---|---|
| `ensureCurrent` | mutation | `{}` | any signed-in identity | Upsert by `tokenIdentifier`. Refresh `firstName` and `lastSeenAt`. Recompute `role` (section 4.3). Audit a role change. Returns `Me`. |
| `me` | query | `{}` | anyone | Returns `Me \| null`. Null when signed out or before `ensureCurrent` has run. |

`Me = { id, firstName, role: "admin" | "user", trustedLender: boolean }`

### 3.4 `tools.ts`

| Function | Type | Args (validators) | Who | Rules and errors |
|---|---|---|---|---|
| `listPublic` | query | `{ category?: Category }` | anyone | Section 2.8. |
| `list` | userQuery | `{ category?: Category }` | user | Active tools, including your own. Each row is a `ToolCard`. |
| `get` | userQuery | `{ toolId: v.id("tools") }` | user | Active tool, or a removed tool where you are the owner or have a loan on it. Otherwise NOT_FOUND. Returns `ToolDetail`. |
| `listMine` | userQuery | `{}` | user | Your active tools, each with `pendingRequestCount` and `availability`. |
| `create` | userMutation | `{ name: v.string(), category, condition, description: v.string() }` | user | Validate lengths and strip control characters. At most 50 active listings per user (LIMIT). Audit `tool.create`. Returns `Id<"tools">`. |
| `update` | userMutation | `{ toolId, name?, category?, condition?, description? }` | owner only (`requireToolOwner`) | Admins cannot edit other people's tools. Same validation as create. Audit. |
| `remove` | userMutation | `{ toolId }` | owner only | If an `approved` loan on the tool has not been returned → CONFLICT "This tool is out on loan. Mark it returned before deleting it." Otherwise soft-delete (`owner_deleted`). Every `requested` loan becomes `cancelled` with `listing_removed`, each one enqueues `loan.cancelled` to the borrower. Audit. |

`availability` for the viewer is one of `"available"`, `"on_loan"` (an `approved` loan where `startDate <= today <= endDate`), or `"booked"` (available today, but has upcoming approved dates, which are returned so the date picker can disable them). It is computed from `loans.by_tool` with status `approved`.

`ToolCard = { id, name, category, condition, description, availability, owner: { firstName, trustedLender }, isMine }`
`ToolDetail = ToolCard & { bookedRanges: { startDate, endDate }[], myOpenRequest: LoanView | null }`

### 3.5 `loans.ts`, including the state machine

```
requested ──approve (owner)──▶ approved ──markReturned (owner)──▶ returned
    │                              │
    ├──decline (owner)──▶ declined └──cancel (borrower, before startDate)──▶ cancelled
    ├──cancel (borrower)──▶ cancelled
    └──(system: listing removed)──▶ cancelled
```

Any transition not drawn here throws CONFLICT "This request is already {status}." `declined`, `cancelled` and `returned` are final. Each transition runs in one mutation that (1) checks who is calling, (2) checks the current status, (3) patches the loan, (4) writes the audit row, and (5) inserts an outbox row and schedules its delivery. Because a Convex mutation is a single transaction, a notification is queued if and only if the state change commits.

| Function | Type | Args | Who | Rules |
|---|---|---|---|---|
| `request` | userMutation | `{ toolId, startDate: v.string(), endDate: v.string(), note?: v.string() }` | any user who is **not** the owner | The tool must be active, else NOT_FOUND. Borrowing your own tool → FORBIDDEN "You can't borrow your own tool." Both dates must match `^\d{4}-\d{2}-\d{2}$` and be real calendar dates, else INVALID_INPUT. `startDate >= today`, `endDate >= startDate`, the loan is at most 14 days, and `startDate <= today + 60 days`. Dates that overlap an `approved` loan on the tool → CONFLICT "Those dates are already booked." The same borrower already has an open (`requested`) request for this tool → CONFLICT. At most 10 open requests per borrower → LIMIT. Inserts `requested` and enqueues `loan.requested` to the owner. Returns `Id<"loans">`. |
| `approve` | userMutation | `{ loanId }` | tool owner only (`requireLoanParty(["owner"])`) | Status must be `requested`. `startDate >= today`, else CONFLICT "This request has expired. Ask the borrower to send new dates." The tool must still be active. The **overlap check runs again inside the transaction** against `approved` loans, so two approvals racing each other cannot both commit (Convex mutations are serializable). Patches `approved` and enqueues `loan.approved` to the borrower. Other overlapping `requested` loans stay as they are and show `conflict: true` to the owner. |
| `decline` | userMutation | `{ loanId, reason?: v.string() }` | tool owner only | Status must be `requested`. Enqueues `loan.declined` to the borrower. |
| `cancel` | userMutation | `{ loanId }` | borrower only | Status is `requested`, or `approved` with `startDate > today`. Enqueues `loan.cancelled` to the owner. |
| `markReturned` | userMutation | `{ loanId }` | **tool owner only** | Status `approved` and `startDate <= today`. Before the start date, the right action is cancel. Enqueues `loan.returned` to the borrower as a receipt. Only the lender can confirm the tool is back, so a borrower cannot close their own overdue loan. |
| `listMyRequests` | userQuery | `{ status?: LoanStatus }` | user | Loans where you are the borrower, newest first, limit 100. `LoanView[]`. |
| `listIncoming` | userQuery | `{ status?: LoanStatus }` | user | Loans where you are the owner. `requested` rows include `conflict: boolean`. `LoanView[]`. |
| `get` | userQuery | `{ loanId }` | either party, or an admin | Others get NOT_FOUND. Returns `LoanView & { note?: string }`. The note is visible to the parties only. |

Admins have **no** extra powers over `approve`, `decline`, `cancel` or `markReturned`. Their powers are the three listed in the spec, in `admin.ts`.

`LoanView = { id, status, startDate, endDate, isOverdue, myRole: "owner" | "borrower" | "admin", tool: { id, name, category, removed: boolean }, counterpart: { firstName, trustedLender }, requestedAt, decidedAt?, returnedAt?, declineReason?, conflict?, lastActivity: ActivityItem | null }`

### 3.6 `activity.ts` (the bonus)

| Function | Type | Args | Who | Returns |
|---|---|---|---|---|
| `forLoan` | userQuery | `{ loanId }` | parties or admin | `ActivityItem[]`, newest first, limit 20 |

`ActivityItem = { kind: "notification" | "reminder" | "delivery_failure", status: "sent" | "failed", channel, occurredAt }`. Non-admins never see `detail`, `n8nExecutionId` or `workflow_error` rows. The frontend renders "Reminder sent 2 days ago" with `Intl.RelativeTimeFormat`.

### 3.7 `admin.ts` (all functions use `adminQuery` / `adminMutation`)

| Function | Type | Args | Behaviour |
|---|---|---|---|
| `removeTool` | mutation | `{ toolId, note?: v.string() }` | Soft-delete with `admin_removed`, allowed even during an active loan (that loan stays and can still be returned). Pending requests are cancelled with `listing_removed`. Audit `tool.admin_remove`. |
| `listAllLoans` | query | `{ status?: LoanStatus, paginationOpts }` | Paginated `LoanView[]` with both parties' first names (`owner`, `borrower`) and `myRole: "admin"`. Borrower notes are not included. |
| `listLenders` | query | `{}` | Users with at least one listing: `{ id, firstName, activeListings, completedLoans, trustedLender }`. |
| `setTrustedLender` | mutation | `{ userId: v.id("users"), trusted: v.boolean() }` | Sets `trustedLender`, `trustedLenderSetBy` and `trustedLenderSetAt`. Audit `user.set_trusted`. |
| `integrationHealth` | query | `{}` | Outbox counts by status, the latest 20 `dead` rows, the latest 20 failed `automationEvents` (with `detail`), and `lastOverdueFetchAt`. |
| `retryOutbox` | mutation | `{ outboxId }` | Only for `dead` rows. Sets `pending`, `attempts = 0`, schedules delivery. Audit. |
| `auditFor` | query | `{ targetTable, targetId }` | The audit trail for a record, for the admin detail views. |

There is deliberately **no** function that changes `role`. Admins come only from `ADMIN_EMAILS` (section 4.3).

### 3.8 Internal functions (cannot be called from clients)

| File | Function | Type | Purpose |
|---|---|---|---|
| `outbox.ts` | `enqueue(ctx, event)` | helper used inside mutations | Insert the outbox row, then `ctx.scheduler.runAfter(0, internal.outbox.deliver, { outboxId })`. |
| `outbox.ts` | `deliver` | internalAction | Section 5.2. |
| `outbox.ts` | `claim` | internalMutation | `pending` → `delivering`, returns the payload. A row that is not `pending` returns null, which stops duplicate runs. |
| `outbox.ts` | `markDelivered` / `markFailed` | internalMutation | Record the result, schedule the backoff, or mark `dead` and log `delivery_failure`. |
| `outbox.ts` | `sweep` | internalMutation (cron, every 10 min) | Rows stuck in `delivering` for more than 5 minutes (the action crashed) → `pending` and reschedule. Also picks up `pending` rows whose time has passed and have no scheduled job. |
| `n8nEndpoints.ts` | `overdueLoans` | internalMutation | Builds the GET response and records `lastOverdueFetchAt`. It is a mutation only because it writes that heartbeat. |
| `n8nEndpoints.ts` | `recordAutomationEvent` | internalMutation | The idempotent upsert from section 5.4. Used by both POST endpoints. |
| `crons.ts` | `missedRunCheck` | internalMutation (hourly) | Section 5.6. |
| `crons.ts` | `retention` | internalMutation (daily) | Deletes `delivered` outbox rows older than 30 days and `automationEvents` older than 180 days. |

## 4. Auth design

### 4.1 Clerk and Convex setup (checked against current docs)

- Clerk dashboard → activate the **Convex integration** → copy the Frontend API URL (`https://<slug>.clerk.accounts.dev` in development).
- `npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<slug>.clerk.accounts.dev`
- `convex/convex.config.ts`:
  ```ts
  import { defineApp } from "convex/server";
  import { v } from "convex/values";
  export default defineApp({
    env: {
      CLERK_JWT_ISSUER_DOMAIN: v.string(),
      ADMIN_EMAILS: v.string(),
      APP_URL: v.string(),
      N8N_REQUEST_WEBHOOK_URL: v.string(),
      CONVEX_TO_N8N_HMAC_SECRET: v.string(),
      N8N_TO_CONVEX_HMAC_SECRET: v.string(),
    },
  });
  ```
- `convex/auth.config.ts`:
  ```ts
  import { AuthConfig } from "convex/server";
  import { env } from "./_generated/server";
  export default {
    providers: [{ domain: env.CLERK_JWT_ISSUER_DOMAIN, applicationID: "convex" }],
  } satisfies AuthConfig;
  ```
- Next (Track B): `components/providers/convex-client-provider.tsx` is a `"use client"` wrapper around `<ConvexProviderWithClerk client={convex} useAuth={useAuth}>`, with `useAuth` from `@clerk/nextjs`. `app/layout.tsx` renders `<ClerkProvider><ConvexClientProvider>…`, and `ClerkProvider` must be the outer one. `proxy.ts` exports `clerkMiddleware()` with the documented matcher. Use `useConvexAuth()` (not Clerk's `useAuth()`) to decide whether Convex is authenticated, and the `<Authenticated>` / `<Unauthenticated>` / `<AuthLoading>` components from `convex/react`.
- The Convex identity includes `email`, `emailVerified` and `givenName` when using the Clerk integration, per the Convex docs.

### 4.2 First sign-in

The signed-in layout renders `<EnsureUser/>`. Once `useConvexAuth().isAuthenticated` is true, it calls `users.ensureCurrent` once per session, then renders its children. Before that, `requireUser` throws UNAUTHENTICATED and the UI shows a loading skeleton. Queries never create users, because Convex queries are read-only.

We don't use a Clerk webhook to sync users. That would add a second signed integration, and the upsert-on-use approach is enough here. A webhook is listed in the production notes for account deletion.

### 4.3 Role bootstrap

In `ensureCurrent`:
```
admins = env.ADMIN_EMAILS.split(",").map(trim+lowercase).filter(Boolean)
isAdmin = identity.emailVerified === true && admins.includes(identity.email?.toLowerCase())
role = isAdmin ? "admin" : "user"
if role changed: patch + writeAudit("user.role_sync", { from, to })
```
- Only a **verified** email counts. Without that, someone could sign up with an unverified admin address.
- The role is synced on every sign-in, so removing an email from `ADMIN_EMAILS` demotes that person the next time they open the app. No UI or public function changes `role`.
- The email is used only for this comparison and is never stored.

## 5. Convex and n8n integration

### 5.1 Signing scheme (both directions)

- **Two secrets, one per direction:** `CONVEX_TO_N8N_HMAC_SECRET` and `N8N_TO_CONVEX_HMAC_SECRET`, each 32 random bytes in hex (`openssl rand -hex 32`). Leaking one does not let an attacker forge messages in the other direction.
- Headers: `X-LendLoop-Timestamp: <unix seconds>` and `X-LendLoop-Signature: v1=<hex HMAC-SHA256>`.
- Canonical string: `v1.<timestamp>.<METHOD>.<path>.<raw body>`, where `path` is the URL pathname only and `raw body` is the exact bytes sent (an empty string for GET). Signing the method and path means a signature for `GET /n8n/overdue-loans` cannot be reused against a POST endpoint.
- Replay window: reject if `|now - timestamp| > 300` seconds. Replays inside the window are harmless, because the GET is read-only and every POST is idempotent.
- Convex verifies with `crypto.subtle.importKey("raw", …, { name: "HMAC", hash: "SHA-256" })` and `crypto.subtle.verify`, which compares in constant time and is available in the default Convex runtime (no `"use node"` needed). It parses the body only **after** the signature checks out.
- Failures return `401 {"error":"unauthorized"}` with no reason given. Convex logs the reason (`missing_header`, `stale`, `bad_signature`) without the body or the signature.
- Request guards on the Convex endpoints: `Content-Type: application/json` on POST, body at most 16 KB, otherwise 400 or 413.

### 5.2 Convex to n8n: outbox, delivery, retries

1. A loan mutation calls `enqueue`, which inserts a `webhookOutbox` row (`pending`) and calls `ctx.scheduler.runAfter(0, internal.outbox.deliver, { outboxId })`. Both are atomic with the state change.
2. `deliver` (internalAction):
   - `claim` (mutation): `pending` → `delivering`, `attempts += 1`. If the row is not `pending`, stop.
   - `body = JSON.stringify(payload)`, sign it against the pathname of `N8N_REQUEST_WEBHOOK_URL`, then `fetch` with a 10-second `AbortSignal.timeout` and headers `X-LendLoop-*` plus `Content-Type`.
   - **2xx** → `markDelivered`.
   - **401, 400, 404, 413** → `markFailed(retryable = false)` → `dead` straight away. A bad signature or a wrong URL will not fix itself by retrying.
   - **408, 429, 5xx, timeout or network error** → `markFailed(retryable = true)`.
3. `markFailed`: if retryable and `attempts < 6`, set `pending` and `nextAttemptAt = now + backoff`, then `runAfter(backoff, deliver)`. The backoff is 30 s, 2 min, 10 min, 30 min, 2 h, each with ±20% random jitter. Otherwise the row becomes `dead`, and the mutation inserts an `automationEvents` row (`kind: "delivery_failure"`, `status: "failed"`, `channel: "n8n"`, `idempotencyKey: "outbox-dead:<eventId>"`). The loan's activity feed and the admin health page both show it.
4. The `sweep` cron recovers rows left in `delivering` by a crashed action.
5. If `N8N_REQUEST_WEBHOOK_URL` is not reachable at all, rows end up `dead` and are visible. An admin can press **Retry** in the health page (`admin.retryOutbox`).

### 5.3 Exactly what crosses the boundary

**Convex → n8n** (`POST {N8N_REQUEST_WEBHOOK_URL}`):
```json
{
  "v": 1,
  "eventId": "b3c1…",
  "type": "loan.approved",
  "occurredAt": "2026-12-15T10:00:00.000Z",
  "loanId": "k17…",
  "recipient": { "role": "borrower", "firstName": "Asha" },
  "tool": { "name": "Cordless drill" },
  "dates": { "start": "2026-12-18", "end": "2026-12-20" },
  "link": "https://lendloop.vercel.app/loans/k17…"
}
```
Not included: email, Clerk ids, user ids, the borrower's note, the tool description, the decline reason, or the other party's name. Discord delivery addresses a person by first name and links into the app, where the full details sit behind auth. Text fields go through `sanitize()`: control characters are removed, `@` becomes `＠` so a tool called `@everyone` cannot ping a channel, backticks are removed, and lengths are capped.

Recipient rules: `loan.requested` → owner. `loan.approved`, `loan.declined`, `loan.returned` → borrower. `loan.cancelled` → owner when the borrower cancelled, borrower when the listing was removed.

**n8n → Convex**, all under `https://<deployment>.convex.site/n8n/…`:

| Endpoint | Request | Response |
|---|---|---|
| `GET /n8n/overdue-loans` | no body | `200 { v: 1, reminderDate: "2026-12-15", loans: [{ loanId, reminderKey, borrowerFirstName, toolName, endDate, daysOverdue, link }] }`. At most 100 loans. Loans that already have a `sent` reminder for today's `reminderKey` are left out. |
| `POST /n8n/reminder-status` | `{ v: 1, reminderKey, loanId, status: "sent" \| "failed", channel: "discord", n8nExecutionId, error? }` | `200 { result: "recorded" \| "duplicate" \| "updated" }` |
| `POST /n8n/automation-events` | `{ v: 1, idempotencyKey, kind: "notification" \| "workflow_error", status: "sent" \| "failed", eventId?, loanId?, channel, workflow?, n8nExecutionId, error? }` | same as above |

**Convex computes `reminderKey = "<loanId>:<YYYY-MM-DD UTC>"`** and n8n only echoes it back. This avoids n8n's `GENERIC_TIMEZONE` and Convex's UTC disagreeing about which day it is. `reminder-status` rejects (400) a `reminderKey` whose prefix is not the given `loanId`. The `error` field is cut to 300 characters and stored only in the admin-only `detail`.

### 5.4 Idempotent write-backs (`recordAutomationEvent`)

Keys:
- Notification sent: `notify:<eventId>`
- Reminder: `reminder:<loanId>:<YYYY-MM-DD>` (the `reminderKey`)
- n8n workflow error: `n8n-error:<executionId>`
- Dead outbox row: `outbox-dead:<eventId>`

Upsert rules, applied inside one mutation:
- No existing row → insert → `recorded`.
- An existing `sent` row → do nothing → `duplicate`. A late `failed` never overwrites a success.
- An existing `failed` row and an incoming `sent` → patch to `sent` → `updated`, because a retry succeeded.
- An existing `failed` row and an incoming `failed` → bump `updatedAt` → `duplicate`.

Convex mutations are serializable. If two retries arrive at the same moment, one commits, the other conflicts and is retried by Convex, and the retry then sees the existing row. Uniqueness therefore holds without a database constraint.

The overdue query leaves out loans that were already reminded today, so a second run on the same day sends no second Discord message. One gap remains: if Discord accepted the message but every write-back retry failed, a manual re-run that same day could send it twice. The production notes cover this with a claim step.

### 5.5 HTTP routes (`convex/http.ts`)

```
GET  /n8n/overdue-loans       → verify(N8N_TO_CONVEX) → runMutation(internal.n8nEndpoints.overdueLoans)
POST /n8n/reminder-status     → verify → zod parse → runMutation(recordAutomationEvent, kind "reminder")
POST /n8n/automation-events   → verify → zod parse → runMutation(recordAutomationEvent)
```
No CORS headers, because only server-to-server calls are expected. An `OPTIONS` request gets a 405.

### 5.6 Missed-run detection

The Convex cron `missedRunCheck` runs hourly. If `integrationState.lastOverdueFetchAt` is more than 26 hours old, it inserts an `automationEvents` row (`kind: "missed_run"`, `status: "failed"`, key `missed-run:<UTC date>`, so it is recorded at most once a day). Comparing elapsed time instead of calendar dates keeps it correct whatever `GENERIC_TIMEZONE` the schedule uses. The admin health page shows it. This catches the one failure n8n cannot report itself: n8n being down, so the schedule never fires and the error workflow never runs.

## 6. n8n workflows

General rules for all three workflows:
- Each starts with a **Config** (Edit Fields / Set) node that holds non-secret values: `convexSiteUrl` (a placeholder `https://YOUR-DEPLOYMENT.convex.site` in the export) and `appName`. We keep `N8N_BLOCK_ENV_ACCESS_IN_NODE=true` (the default), so `$env` is not used. Opening up `$env` would let anyone who can edit workflows read every container variable, including `N8N_ENCRYPTION_KEY`.
- Secrets live only in n8n credentials, which n8n encrypts at rest with `N8N_ENCRYPTION_KEY`:
  - `LendLoop HMAC Convex→n8n` (Crypto credential, Hmac Secret field)
  - `LendLoop HMAC n8n→Convex` (Crypto credential, Hmac Secret field)
  - `LendLoop Discord neighbours` (Discord Webhook credential)
  - `LendLoop Discord ops` (Discord Webhook credential, for the error channel)
- Every HTTP Request node: **Settings → Retry On Fail: on, Max Tries 3, Wait Between Tries 5000 ms**. **Options → Timeout 10000 ms.** **Response → Never Error: off**, so a non-2xx response throws and counts toward retries.
- **Error text is redacted before it leaves n8n.** Errors from the Discord and HTTP Request nodes can contain the request URL, and a Discord webhook URL contains its token. Every place that forwards an error message (workflow (a) step 12, workflow (b) step 8, the Error Handler summary) first passes it through a **Code** node "Redact": it replaces any `https?://\S+` with `[url]`, replaces runs of 24 or more hex or base64 characters with `[redacted]`, then cuts to 300 characters. Convex applies the same redaction in `sanitize()` before storing `detail`, as a second layer.
- Every Discord node: Retry On Fail with 3 tries and a 5000 ms wait, which also covers Discord 429 rate limits. Where the node offers it, set allowed mentions to none. Convex also sanitises `@`.
- Workflow settings: **Error Workflow = LendLoop Error Handler**, Save failed executions: all, Save successful executions: all (pruned by `EXECUTIONS_DATA_MAX_AGE`).

Signing a request to Convex follows the same three nodes each time:
1. Set: `ts = {{ Math.floor(Date.now()/1000) }}`, `bodyString = {{ JSON.stringify({...}) }}` (empty for GET), `canonical = v1.{{ts}}.POST./n8n/reminder-status.{{bodyString}}`
2. Crypto: action Hmac, type SHA256, encoding HEX, value `{{ $json.canonical }}`, credential `LendLoop HMAC n8n→Convex`, output property `sig`
3. HTTP Request: headers `X-LendLoop-Timestamp: {{ts}}` and `X-LendLoop-Signature: v1={{sig}}`, **Body Content Type: Raw**, content type `application/json`, body `{{ $json.bodyString }}`. Sending the pre-serialised string means the bytes signed are the bytes sent.

### 6.1 (a) Request Notification

1. **Webhook** "Loan event in": POST, path `lendloop/request-events`, Respond = *Using 'Respond to Webhook' node*, Options → **Raw Body: on**. Authentication: none, because the HMAC check comes next. Optionally add the Webhook IP allowlist later.
2. **Extract From File** "Raw body to text": turns the binary `data` into a `rawBody` string. **Build-time check:** confirm the HMAC is computed over the exact raw bytes and not over re-serialised JSON. Test with a payload containing a non-ASCII name like "Zoë". If this node changes bytes, use a Code node with `this.helpers.getBinaryDataBuffer(0, "data")` instead.
3. **Config** (Set).
4. **Set** "Canonical": `ts` and `sig` from the headers (with the `v1=` prefix removed), and `canonical = v1.{{ts}}.POST./webhook/lendloop/request-events.{{rawBody}}`.
5. **Crypto** "Expected HMAC": Hmac SHA256 HEX with credential `LendLoop HMAC Convex→n8n` → `expectedSig`.
6. **Code** "Verify": plain JavaScript, no imports. A constant-time comparison (XOR across both strings, length-checked), `Math.abs(now - ts) <= 300`, then `JSON.parse(rawBody)` and checks for `v === 1` and the required fields. It outputs `{ valid, event }` and does not throw, because a forged request should not fill the error channel.
7. **IF** `valid`:
   - false → **Respond to Webhook** 401 `{"error":"unauthorized"}`. The Convex outbox records the 401 as `dead`, so the failure is visible on the Convex side.
   - true → next node.
8. **Respond to Webhook** 202 `{"result":"accepted"}`. The webhook replies here, right after verification, so Convex's outbox only tracks "n8n has the event". From this point, n8n's retries and the error workflow are responsible.
9. **Remove Duplicates**, operation "Remove items processed in previous executions", on `event.eventId`. It silently drops replays and outbox retries whose first attempt actually reached n8n, and the write-back key `notify:<eventId>` is a second guard. (Confirm the operation's name in 3.6.)
10. **Switch** on `event.type` → five **Set** nodes that build `content`, for example: "Hi Asha, your request to borrow *Cordless drill* (18 to 20 Dec) was approved. Details: <link>". Only fields from the payload are used.
11. **Discord** "Notify" (Webhook connection, credential `LendLoop Discord neighbours`), with retry. **On Error: Continue (using error output)**.
12. Success branch → Set `{ idempotencyKey: "notify:"+eventId, kind: "notification", status: "sent", eventId, loanId, channel: "discord", n8nExecutionId: $execution.id }`. Error branch → the same with `status: "failed"` and `error: $json.error.message` truncated to 300.
13. Sign → **HTTP Request** POST `{{convexSiteUrl}}/n8n/automation-events` (with retry).
14. On the error branch only, after the write-back: **Stop and Error** "Discord delivery failed for event {{eventId}}". The execution is then marked failed and the Error Handler runs.

### 6.2 (b) Overdue Reminders

1. **Schedule Trigger**: daily at 09:00 in `GENERIC_TIMEZONE`.
2. **Config**.
3. Sign GET: canonical `v1.{{ts}}.GET./n8n/overdue-loans.` (the body is empty) → **Crypto** → **HTTP Request** GET `{{convexSiteUrl}}/n8n/overdue-loans` (with retry).
4. **IF** `loans.length === 0` → **No Operation** (end).
5. **Split Out** `loans`.
6. **Loop Over Items**, batch size 1, followed by **Wait** 1 s. This keeps us under Discord's webhook rate limit.
7. **Discord** "Reminder": "Hi {{borrowerFirstName}}, *{{toolName}}* was due back on {{endDate}} ({{daysOverdue}} days ago). Please arrange the return: {{link}}". Retry on fail, **On Error: Continue (using error output)**.
8. Success → Set `{ reminderKey, loanId, status: "sent", channel: "discord", n8nExecutionId }`. Error → the same with `status: "failed"` and `error`.
9. Sign → **HTTP Request** POST `{{convexSiteUrl}}/n8n/reminder-status` (with retry) → back to the loop.
10. After the loop: **Code** "Count failures" over every write-back body → **IF** `failed > 0` → **Stop and Error** "{{failed}} of {{total}} reminders failed". One bad item never stops the rest of the batch, and a partial failure still shows up as a failed execution.

### 6.3 (c) Error Handler

1. **Error Trigger**.
2. **Config**.
3. **Set** "Summary": `workflow = $json.workflow.name`, `executionId = $json.execution.id`, `executionUrl = $json.execution.url`, `lastNode = $json.execution.lastNodeExecuted`, `message` cut to 300 characters. No item data, so no personal data.
4. Two parallel branches, each with **On Error: Continue** so either can succeed on its own:
   - **Discord** (credential `LendLoop Discord ops`): "[LendLoop] {{workflow}} failed at {{lastNode}}: {{message}} ({{executionUrl}})".
   - Sign → **HTTP Request** POST `/n8n/automation-events` with `{ idempotencyKey: "n8n-error:"+executionId, kind: "workflow_error", status: "failed", channel: "n8n", workflow, n8nExecutionId: executionId, error: message }`.
5. If both branches fail, the n8n execution list still shows the failure, and Convex's missed-run check catches a missing overdue run. Nothing fails silently at any single point.

### 6.4 Export, import and the secret check

- Export: `docker compose exec n8n n8n export:workflow --all --separate --pretty --output=/workflows`, with `./n8n/workflows` mounted at `/workflows`. Credentials are **never** exported, and `--decrypted` is never used. Exported workflows refer to credentials by `{ id, name }` only.
- Import: `docker compose exec n8n n8n import:workflow --separate --input=/workflows`. Then create the four credentials by hand (listed in `n8n/README.md`), point each node at them, set the Config node's `convexSiteUrl`, and **re-link the Error Workflow** in each workflow's settings, because the error workflow's id changes on import.
- `scripts/check-n8n-exports.ts` (run with `bun run check:n8n`, in CI and as a pre-commit hook). It fails if any workflow JSON:
  - contains `discord.com/api/webhooks` or `discordapp.com/api/webhooks`
  - contains a hex string of 32 or more characters, or a base64 string of 40 or more characters, outside `id`/`versionId`/`webhookId` fields
  - has a credential object with a `data` key
  - has any key matching `/secret|token|password|apikey|hmac/i` whose value is a literal and not an `={{ … }}` expression or a credential reference
  - has a non-empty `pinData` (pinned test data may contain real names)
  - has a `convexSiteUrl` other than the placeholder

  Optionally, `gitleaks` runs in CI as a second check.

### 6.5 The `NODE_FUNCTION_ALLOW_BUILTIN` decision

We don't need it, because HMAC runs in the Crypto node with a credential, and the constant-time comparison is plain JavaScript. If a builder still chooses `require("crypto")` in a Code node, then on n8n 3.x with external runners the setting goes in `n8n/n8n-task-runners.json` under the JavaScript runner's `env-overrides` (`"NODE_FUNCTION_ALLOW_BUILTIN": "crypto"`), mounted into the runners container at `/etc/n8n-task-runners.json`. Setting it on the main container has no effect. The HMAC secret would still have to come from somewhere other than `$env`, which is another reason to keep the Crypto node approach.

## 7. docker-compose and topology

### 7.1 `n8n/docker-compose.yml` (sketch)

```yaml
services:
  n8n:
    image: n8nio/n8n:3.6.4
    restart: unless-stopped
    ports: ["127.0.0.1:5678:5678"]          # loopback only; Tailscale exposes it
    env_file: .env                           # gitignored; .env.example lists names
    environment:
      N8N_ENCRYPTION_KEY: ${N8N_ENCRYPTION_KEY}
      WEBHOOK_URL: ${N8N_PUBLIC_WEBHOOK_BASE}           # https://<host>.<tailnet>.ts.net/
      N8N_EDITOR_BASE_URL: ${N8N_EDITOR_BASE_URL}       # https://<host>.<tailnet>.ts.net:8443/
      N8N_PROXY_HOPS: "1"
      GENERIC_TIMEZONE: ${GENERIC_TIMEZONE}
      TZ: ${GENERIC_TIMEZONE}
      N8N_BLOCK_ENV_ACCESS_IN_NODE: "true"              # explicit; see section 6
      N8N_RUNNERS_MODE: external
      N8N_RUNNERS_BROKER_LISTEN_ADDRESS: 0.0.0.0
      N8N_RUNNERS_AUTH_TOKEN: ${N8N_RUNNERS_AUTH_TOKEN}
      N8N_SSRF_PROTECTION_ENABLED: "true"               # only public hosts are called
      EXECUTIONS_DATA_PRUNE: "true"
      EXECUTIONS_DATA_MAX_AGE: "336"                    # hours (14 days)
      N8N_DIAGNOSTICS_ENABLED: "false"
      N8N_PERSONALIZATION_ENABLED: "false"
    volumes:
      - n8n_data:/home/node/.n8n
      - ./workflows:/workflows
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:5678/healthz || exit 1"]
      interval: 30s
  task-runners:
    image: n8nio/runners:3.6.4                           # must match n8n's version
    restart: unless-stopped
    environment:
      N8N_RUNNERS_TASK_BROKER_URI: http://n8n:5679
      N8N_RUNNERS_AUTH_TOKEN: ${N8N_RUNNERS_AUTH_TOKEN}
    depends_on: [n8n]
volumes:
  n8n_data:
```
`NODE_FUNCTION_ALLOW_BUILTIN` is intentionally left out (section 6.5). `N8N_ENCRYPTION_KEY` must be backed up: without it, the stored credentials cannot be decrypted. Check during the build that the health check command exists in the image; if not, switch to `curl` or remove it.

### 7.2 Local development topology

The problem: a cloud Convex deployment cannot reach `localhost:5678`, and a local Convex deployment has no public URL. Vercel preview deployments and the outbound webhook both need public URLs.

**Recommendation: use a cloud Convex dev deployment (`bunx convex dev`) and expose n8n through Tailscale Funnel.** Reject the local Convex deployment (`convex dev --local` / `convex deployment select local`) for the integration work. It is fine for offline UI work, but:
- Convex can't call n8n unless n8n is public anyway.
- n8n would have to call `host.docker.internal:3211`, which needs the SSRF allowlist to be relaxed for private ranges.
- Vercel previews could not connect to it.

Setup on the Mac mini:
```
# public: only the webhook path
tailscale funnel --bg --https=443 --set-path=/webhook http://127.0.0.1:5678/webhook
# tailnet-only: the editor
tailscale serve  --bg --https=8443 http://127.0.0.1:5678
```
- Funnel only allows ports 443, 8443 and 10000 and only `*.ts.net` names, both of which are fine here. Check the exact combination of `--set-path` flags during the build with `tailscale funnel status`. The aim is that the editor and REST API are **not** reachable from the internet, only `/webhook/*`.
- Convex env: `N8N_REQUEST_WEBHOOK_URL=https://<host>.<tailnet>.ts.net/webhook/lendloop/request-events`.
- n8n reaches Convex at `https://<deployment>.convex.site` (the HTTP Actions URL, **not** `.convex.cloud`). It is public and HTTPS, so it passes SSRF protection with no allowlist.
- The same n8n instance and Funnel URL serve production too (SPEC section 9). **Each Convex deployment gets its own copy of the three workflows**, because a webhook can only verify one secret: production uses `lendloop/request-events`, development uses `lendloop-dev/request-events`. Each copy has its own Config node (`convexSiteUrl`), its own pair of HMAC credentials and its own Discord channel, so dev events never reach the production channel. Both sets are exported (`n8n/workflows/prod/` and `n8n/workflows/dev/`). If keeping six workflows in sync is too much for the take-home, wire only one Convex deployment to n8n at a time and say so in the README.

## 8. Environment variables (names only)

| Where | Name | Purpose |
|---|---|---|
| Next (local `.env.local` and Vercel) | `NEXT_PUBLIC_CONVEX_URL` | Convex client URL (`.convex.cloud`) |
| | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk |
| | `CLERK_SECRET_KEY` | Clerk server-side (proxy, `auth.protect()`) |
| | `NEXT_PUBLIC_CLERK_SIGN_IN_URL` (optional) | If a custom sign-in route is used |
| Vercel build only | `CONVEX_DEPLOY_KEY` | `bunx convex deploy --cmd 'bun run build'` |
| Convex dashboard (declared in `convex.config.ts`) | `CLERK_JWT_ISSUER_DOMAIN` | Clerk Frontend API URL |
| | `ADMIN_EMAILS` | Comma-separated admin emails (verified emails only count) |
| | `APP_URL` | Base for links in notification payloads |
| | `N8N_REQUEST_WEBHOOK_URL` | Workflow (a) webhook |
| | `CONVEX_TO_N8N_HMAC_SECRET` | Signs outbound webhooks |
| | `N8N_TO_CONVEX_HMAC_SECRET` | Verifies n8n's calls |
| n8n container (`n8n/.env`, gitignored) | `N8N_ENCRYPTION_KEY` | Encrypts stored credentials |
| | `N8N_RUNNERS_AUTH_TOKEN` | Runner to broker auth |
| | `N8N_PUBLIC_WEBHOOK_BASE` → `WEBHOOK_URL` | Public Funnel base |
| | `N8N_EDITOR_BASE_URL` | Tailnet-only editor URL |
| | `GENERIC_TIMEZONE` | Schedule timezone |
| n8n credentials (UI, never in files) | `LendLoop HMAC Convex→n8n`, `LendLoop HMAC n8n→Convex`, `LendLoop Discord neighbours`, `LendLoop Discord ops` | Same secret values as the Convex pair; Discord webhook URLs |

## 9. Build plan: two parallel tracks

**Step 0, done once by one person before the tracks split.** Next 16 App Router init with bun, `bunx convex dev` init (cloud dev deployment), shadcn init, and every dependency for both tracks in `package.json` (`convex`, `convex-helpers`, `zod`, `@clerk/nextjs`, shadcn dependencies; dev: `vitest`, `convex-test`, `@edge-runtime/vm`). It also creates `tsconfig.json`, the ESLint config (including the restricted-imports rule from section 3.1), `.gitignore` (`.env*`, `n8n/.env`, `.convex/`), `vitest.config.ts`, the `test`, `check:n8n` and `typecheck` scripts, and an empty `README.md`.

After step 0 the tracks never touch the same files. Track A owns `convex/**`, `n8n/**`, `scripts/**`, `docs/backend/**` and `.github/**`. Track B owns `app/**`, `components/**`, `lib/**`, `proxy.ts` and `docs/frontend/**`. A new dependency is requested from the other track instead of edited in. `README.md` is written last, jointly.

### 9.1 API contract for Track B

Import with `import { api } from "@/convex/_generated/api"`. Types: `Category`, `Condition`, `LoanStatus`, `Me`, `ToolCard`, `ToolDetail`, `LoanView` and `ActivityItem` are exported from `convex/lib/views.ts` (types only).

```
Public
  api.tools.listPublic        query    { category?: Category }                       → { name, category }[]
Session
  api.users.ensureCurrent     mutation {}                                            → Me
  api.users.me                query    {}                                            → Me | null
Tools
  api.tools.list              query    { category?: Category }                       → ToolCard[]
  api.tools.get               query    { toolId }                                    → ToolDetail
  api.tools.listMine          query    {}                                            → (ToolCard & { pendingRequestCount })[]
  api.tools.create            mutation { name, category, condition, description }    → Id<"tools">
  api.tools.update            mutation { toolId, name?, category?, condition?, description? } → null
  api.tools.remove            mutation { toolId }                                    → null
Loans
  api.loans.request           mutation { toolId, startDate, endDate, note? }         → Id<"loans">
  api.loans.approve           mutation { loanId }                                    → null
  api.loans.decline           mutation { loanId, reason? }                           → null
  api.loans.cancel            mutation { loanId }                                    → null
  api.loans.markReturned      mutation { loanId }                                    → null
  api.loans.listMyRequests    query    { status?: LoanStatus }                       → LoanView[]
  api.loans.listIncoming      query    { status?: LoanStatus }                       → LoanView[]
  api.loans.get               query    { loanId }                                    → LoanView & { note? }
Activity (bonus)
  api.activity.forLoan        query    { loanId }                                    → ActivityItem[]
Admin (pages under /admin; hide the nav for non-admins, but the server enforces)
  api.admin.removeTool        mutation { toolId, note? }                             → null
  api.admin.listAllLoans      query    { status?, paginationOpts }                   → PaginationResult<LoanView>
  api.admin.listLenders       query    {}                                            → { id, firstName, activeListings, completedLoans, trustedLender }[]
  api.admin.setTrustedLender  mutation { userId, trusted }                           → null
  api.admin.integrationHealth query    {}                                            → { outbox: Record<status, number>, dead: …[], failures: …[], lastOverdueFetchAt? }
  api.admin.retryOutbox       mutation { outboxId }                                  → null
```
Error handling contract: catch `ConvexError`, show `err.data.message`, and branch on `err.data.code` (`UNAUTHENTICATED` → sign-in, `NOT_FOUND` → 404 view). Dates are sent as `YYYY-MM-DD` strings. Until A3 lands, Track B can build against a `lib/mock-data.ts` with these shapes.

### 9.2 Track A tasks (in order)

- **A0** `convex.config.ts`, `auth.config.ts`, CI skeleton. Add one test that reads `env.ADMIN_EMAILS` through the typed `env` from `_generated/server`. The typed `env` is new and it is not confirmed that convex-test 0.0.76 fills it in. If the test fails, read env vars through `process.env` in a single `lib/env.ts` and record that in `docs/backend`.
- **A1** `schema.ts` (section 2), `lib/errors.ts`, `lib/dates.ts`, `lib/sanitize.ts`, `lib/views.ts` types.
- **A2** `lib/auth.ts` and `lib/functions.ts` builders, `users.ts` (ensureCurrent and role bootstrap), and the auth tests.
- **A3** `tools.ts` and `loans.ts` with state machine, overlap and date rules, and audit writes. Outbox `enqueue` is stubbed at this point (it inserts the row only). Then the authz and state-machine tests.
- **A4** `admin.ts`, `activity.ts`, with tests.
- **A5** `lib/hmac.ts` with tests, `outbox.ts` (claim, deliver, markDelivered/markFailed, sweep), `crons.ts`, with outbox tests.
- **A6** `http.ts`, `n8nEndpoints.ts`, `lib/contracts.ts`, with HTTP and idempotency tests (`t.fetch`).
- **A7** `n8n/docker-compose.yml`, `.env.example`, Tailscale setup, the three workflows, export, `scripts/check-n8n-exports.ts`, `n8n/README.md`.
- **A8** `docs/backend/architecture.md` (with a sequence diagram), `security.md` (threat model: forged webhook, replay, IDOR on loans, privilege escalation, mention injection, secret leakage through exports), and `integration.md` (the wire contract from section 5.3).

### 9.3 Track B tasks (in order)

- **B0** The yellow theme tokens, `ClerkProvider`, `ConvexClientProvider`, `proxy.ts`.
- **B1** Public landing page (`tools.listPublic`, "Sign in to lend or borrow" button).
- **B2** Signed-in shell, `<EnsureUser/>`, navigation (Tools, My listings, My requests, Incoming, Admin when `me.role === "admin"`).
- **B3** Tools grid with a category filter, tool detail with the request dialog (a date range picker that disables `bookedRanges`), the create/edit listing form.
- **B4** My requests, Incoming (approve, decline with reason, mark returned), loan detail with the activity timeline.
- **B5** Admin pages: all loans, lenders (Trusted toggle), integration health (dead outbox rows with Retry).
- **B6** Empty, loading and error states, toasts for `ConvexError` messages, accessibility pass.

### 9.4 Test plan

**Unit tests (convex-test with Vitest, `bun run test`).** Identities come from `t.withIdentity({ tokenIdentifier, subject, email, emailVerified, givenName })`. Env vars are set in the test setup. `vi.useFakeTimers()` with `t.finishAllScheduledFunctions(vi.runAllTimers)` drives the outbox, and `fetch` is stubbed with `vi.stubGlobal`.

Authorization:
- A signed-out caller on every userQuery and userMutation → UNAUTHENTICATED. `tools.listPublic` works signed out and returns only `{ name, category }` (assert the exact key set).
- User B cannot `tools.update` or `tools.remove` user A's tool → FORBIDDEN, and the tool is unchanged.
- User C, who is neither party, cannot `approve`, `decline` or `markReturned` a loan on A's tool, and cannot `loans.get` it → NOT_FOUND in every case (a non-party must not learn the loan exists).
- The borrower cannot approve their own request or mark it returned. The owner cannot `cancel` as if they were the borrower.
- `loans.request` on your own tool → FORBIDDEN.
- An admin cannot approve a loan on someone else's tool, cannot `tools.update` someone else's tool, but can `admin.removeTool` it. An admin can `listAllLoans` and `setTrustedLender`. A plain user gets FORBIDDEN on every `admin.*` function.
- Role bootstrap: an email in `ADMIN_EMAILS` with `emailVerified: false` → `user`. Verified → `admin`. Removed from the list → demoted on the next `ensureCurrent`, with an audit row written.
- Activity: a non-party gets NOT_FOUND. A party never sees `detail` or `workflow_error` rows.

State machine and validation:
- Every illegal transition → CONFLICT (for example approving a `declined` loan, or returning a `requested` one).
- Dates: invalid format, `2026-02-30`, a start in the past, end before start, more than 14 days, more than 60 days ahead.
- Overlap: approve A for 10 to 12, then B's request for 12 to 14 → CONFLICT on request. Two pending requests for the same dates: approving the second after the first → CONFLICT.
- Removing a listing with an active loan → CONFLICT. Admin removal cancels pending requests and enqueues `loan.cancelled`.
- Each transition inserts exactly one outbox row whose payload matches the section 5.3 field allowlist (assert the exact key set; no `note`, no ids other than `loanId`).

HMAC (`lib/hmac.ts` and the HTTP endpoints):
- A known test vector (fixed secret, timestamp and body → a fixed hex value), computed independently and checked in.
- Correct signature → 200. One flipped body byte → 401. Wrong method or path in the canonical string → 401. Timestamp 301 s old or 301 s ahead → 401. Missing headers → 401. Signed with the *other* direction's secret → 401. A non-JSON content type → 400. A 17 KB body → 413.

Idempotency:
- Post the same `reminder-status` twice → one row, responses `recorded` then `duplicate`.
- `failed` then `sent` → one row, now `sent` (`updated`). `sent` then `failed` → still `sent`.
- After a `sent` reminder today, `overdue-loans` no longer lists that loan, and tomorrow it lists it again with a new key.
- Outbox: a stubbed 503 three times and then 200 → `delivered`, `attempts = 4`. A stubbed 401 → `dead` after one attempt, plus one `delivery_failure` event. Calling `deliver` twice for the same row → only one `fetch`.

Redaction: a write-back whose `error` contains `https://discord.com/api/webhooks/123/SECRETTOKEN` is stored with `[url]` and no token.

Export check: `scripts/check-n8n-exports.test.ts` with fixtures (a clean workflow passes; one containing a Discord webhook URL, a `data` credential block or `pinData` fails).

**End-to-end manual script** (`docs/backend/e2e.md`):
1. `docker compose -f n8n/docker-compose.yml up -d`. Start Tailscale serve and funnel. Import the workflows, create the four credentials, set Config and the error workflow links, activate (a), (b) and (c).
2. `bunx convex dev` and `bun dev`. Set the Convex env vars, with the HMAC values matching the n8n credentials.
3. Sign in as Admin (an email in `ADMIN_EMAILS`) and as Alice and Bob (two browsers).
4. Alice lists a drill. Signed out, the landing page shows "Cordless drill · Power tools" and nothing else.
5. Bob requests 3 days → the neighbours channel gets "Hi Alice…". The loan activity shows "Notification sent just now".
6. Alice approves → Bob is notified. Bob tries the same dates again → "Those dates are already booked."
7. In the Convex dashboard, set the loan's `endDate` to yesterday (dev data only). Run workflow (b) by hand → reminder in Discord, and the activity shows "Reminder sent just now". Run (b) again → no second Discord message.
8. Replay test: `curl` the webhook with a captured body and an old timestamp → 401. Change one byte → 401.
9. Failure test: stop n8n, approve another request. The outbox row shows `pending` with retries, then `dead` (shorten the backoff with a dev flag), and the admin health page shows it. Start n8n and press Retry → delivered.
10. Error workflow test: break the Discord credential, trigger an event → the ops channel alert (if that credential is intact) and a `workflow_error` row in the admin health page.
11. Authorization in the UI: Bob opens `/loans/<Alice's other loan id>` → not found. Bob calls `api.tools.remove` on Alice's tool from the browser console → FORBIDDEN.
12. Admin marks Alice as Trusted Lender → the badge appears. Admin removes Bob's listing → Bob's pending borrowers are notified of the cancellation.
13. Run `bun run check:n8n` → passes. Run `git grep -nE "discord.com/api/webhooks|HMAC_SECRET="` → nothing found.

## 10. Production changes (README bullets)

- Run n8n on managed infrastructure, or at least a VM with backups, instead of a Mac mini. Use Postgres instead of SQLite, queue mode with workers, and the external task runners we already use. Back up and rotate `N8N_ENCRYPTION_KEY` (n8n 3.x enables key rotation by default).
- Put n8n's public webhook behind a WAF or API gateway with rate limiting and an IP allowlist for Convex's egress, keeping the editor private (as now, tailnet only) behind SSO.
- Rotate the HMAC secrets on a schedule, with a dual-secret overlap (accept `v1` signed with either the old or new key during rotation) and key ids in the signature header.
- Add a claim step for reminders (`POST /n8n/reminders/claim` before sending to Discord), so even a manual same-day re-run after a lost write-back cannot double-send.
- Deliver to individual people (email through a provider with signed webhooks, or Discord DMs through a bot) instead of a shared channel. Store contact preferences with explicit consent, and keep sending only first names and links.
- Add a Clerk webhook (Svix-signed) for `user.deleted`, to anonymise the user row and handle data-deletion requests. Write a retention policy into the docs; the current cron already prunes logs.
- Use `@convex-dev/rate-limiter` for listing and request creation per user, and possibly `@convex-dev/workpool` or `@convex-dev/action-retrier` in place of the hand-written outbox loop once its semantics are reviewed.
- Observability: Convex log streams to Datadog or Axiom, Sentry for the Next app and Convex functions, alerts on `dead` outbox rows, `missed_run` and `workflow_error` events, and n8n execution metrics.
- Use per-neighbourhood timezones for "today" and "overdue" instead of UTC.
- Separate Clerk, Convex and n8n instances per environment (dev, preview, prod), with distinct secrets and Discord channels. Use preview deployments for PRs.
- Security headers on Vercel (CSP, HSTS, frame-ancestors). Dependency scanning and secret scanning (gitleaks) in CI, which already runs the n8n export check.
- Admin actions with step-up auth (Clerk reverification) and a second admin's approval for role changes once roles are managed in-app.

## Sources

- Convex and Clerk: https://docs.convex.dev/auth/clerk (Next.js section, `convex.config.ts` env, `auth.config.ts`, `ConvexClientProvider`, `proxy`/middleware)
- Convex identity fields: https://docs.convex.dev/auth/functions-auth
- Convex env vars: https://docs.convex.dev/production/environment-variables
- Convex scheduling (actions at most once, mutations exactly once): https://docs.convex.dev/scheduling/scheduled-functions
- Convex HTTP actions (`.convex.site`, limits, CORS): https://docs.convex.dev/functions/http-actions
- Convex local deployments (no public URL): https://docs.convex.dev/cli/local-deployments
- convex-test with Vitest and edge-runtime: https://docs.convex.dev/testing/convex-test
- `ConvexProviderWithClerk` source (the `aud === "convex"` check), convex 1.51.2 npm tarball, `dist/esm/react-clerk/ConvexProviderWithClerk.js`
- Clerk `clerkMiddleware` and `proxy.ts`, `createRouteMatcher` deprecation: https://clerk.com/docs/reference/nextjs/clerk-middleware
- n8n 2.0 breaking changes (env access blocked, task runners by default): https://docs.n8n.io/changelog/v20-breaking-changes
- n8n 3.0 breaking changes (SSRF ranges, encryption key rotation, runner timeout): https://docs.n8n.io/changelog/v30-breaking-changes
- n8n task runners (external mode, `n8nio/runners`, `NODE_FUNCTION_ALLOW_BUILTIN` in the launcher config): https://docs.n8n.io/hosting/configuration/task-runners
- n8n Crypto node and Crypto credentials (Hmac Secret): https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.crypto and https://docs.n8n.io/integrations/builtin/credentials/crypto
- n8n Webhook node (Raw Body, IP allowlist, Respond to Webhook): https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook
- n8n SSRF protection: https://docs.n8n.io/deploy/host-n8n/configure-n8n/security/enable-ssrf-protection
- n8n security env vars (`N8N_BLOCK_ENV_ACCESS_IN_NODE` default `true`): https://docs.n8n.io/deploy/host-n8n/configure-n8n/basic-configuration/use-environment-variables/security
- Tailscale Funnel (ports 443/8443/10000, `--set-path`): https://tailscale.com/kb/1223/funnel and https://tailscale.com/kb/1311/tailscale-funnel
