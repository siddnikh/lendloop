# Convex API contract for the frontend

This is the contract in `PLAN_BACKEND.md` section 9.1, with the differences listed below. Everything not mentioned here is unchanged.

Import functions with `import { api } from "@/convex/_generated/api"` and types with `import type { ... } from "@/convex/lib/views"`.

## Differences from PLAN_BACKEND.md section 9.1

| Function or type | Difference |
|---|---|
| `ToolDetail` (from `api.tools.get`) | Adds `removed: boolean`. A removed tool is still returned to its owner and to anyone who has a loan on it. |
| `LoanView` | Adds `cancelledAt?: number`. |
| `api.tools.listMine` | Returns `MyToolCard[]`, which is `ToolCard & { pendingRequestCount: number }`. |
| `api.admin.listAllLoans` | Returns `PaginationResult<AdminLoanView>`. `AdminLoanView` is `LoanView & { owner: PublicPerson; borrower: PublicPerson }`. When the admin is not a party, `myRole` is `"admin"` and `counterpart` is the owner. |
| `api.admin.integrationHealth` | Returns `{ outbox: { pending, delivering, delivered, dead, unconfirmed }` (counts; the first four are capped at 1000 each, `unconfirmed` at 20), `dead: OutboxSummary[]`, `unconfirmed: OutboxSummary[]`, `failures: { id, kind, channel, loanId, workflow, n8nExecutionId, detail, occurredAt }[]`, `lastOverdueFetchAt: number \| null }`, where `OutboxSummary` is `{ id, eventId, eventType, loanId, attempts, lastHttpStatus, lastError, updatedAt }`. `unconfirmed` lists delivered rows that n8n never confirmed as posted to Discord (at most 20). Nullable fields are `null`, not missing. `outbox.unconfirmed` and `unconfirmed` are additions; existing fields are unchanged. |
| `api.admin.retryOutbox` | `{ outboxId }` → `null`. Accepts a `dead` row, or a `delivered` row listed in `unconfirmed` (shown as "Resend"). Any other row throws `CONFLICT`. |
| `api.admin.retryAllDead` | `{}` → `{ retried: number, remaining: boolean }`. Re-queues up to 100 `dead` rows; `remaining` is true when more are left. Unconfirmed rows are not included. |
| `api.admin.auditFor` | `{ targetTable, targetId }` → `{ id, action, actorId, details, at }[]`, newest first, at most 100. |
| `api.tools.listPublic`, `api.tools.list` | `listPublic` returns only active tools that are not on loan today. Without a category filter, both are ordered by category key in reverse alphabetical order, then newest first within a category. With a filter, they are newest first. Sort on the client if you need a different order. |
| `api.tools.remove` | It is also blocked when a future booking is approved, not only during an active loan. The borrower has to cancel first. |

## Exported types

`convex/lib/views.ts` exports these types: `Category`, `Condition`, `LoanStatus`, `Role`, `Availability`, `Me`, `PublicPerson`, `DateRange`, `ToolCard`, `MyToolCard`, `ToolDetail`, `LoanView`, `AdminLoanView` and `ActivityItem`.

The `ConvexError` payload type is `AppErrorData = { code, message }`, exported from `convex/lib/errors.ts`. `code` is one of `UNAUTHENTICATED | FORBIDDEN | NOT_FOUND | INVALID_INPUT | CONFLICT | LIMIT`.

## Behaviour the UI should know about

- Call `api.users.ensureCurrent` once after `useConvexAuth().isAuthenticated` turns true. Until it has run, every `user*` function throws `UNAUTHENTICATED` with the message "Finish signing in and try again."
- Date rules for `api.loans.request`, all in UTC: the start date is today or later, the end date is on or after the start date, a loan lasts at most 14 days counting both ends, and the start date is at most 60 days ahead. Disable `ToolDetail.bookedRanges` in the date picker.
- `availability` is one of three values:
  - `"on_loan"`: an approved loan has started and has not been returned, overdue loans included.
  - `"booked"`: there are only future approved loans.
  - `"available"`: there are no approved loans.
- `LoanView.conflict` appears only for the owner on `requested` loans. It is true when the dates overlap an approved loan, which means approving would fail.
- Permissions:
  - Only the owner can call `approve`, `decline` and `markReturned`.
  - Only the borrower can call `cancel`, and only while the loan is `requested`, or `approved` with a start date still in the future.
  - Admins have no extra powers over loans.
