# Convex API contract for the frontend

This is the contract in `PLAN_BACKEND.md` section 9.1, with the differences listed below. Everything not mentioned here is unchanged.

Import functions with `import { api } from "@/convex/_generated/api"` and types with `import type { ... } from "@/convex/lib/views"`.

## Differences from PLAN_BACKEND.md section 9.1

| Function or type | Difference |
|---|---|
| `ToolDetail` (from `api.tools.get`) | Adds `removed: boolean`. A removed tool is still returned to its owner and to anyone who has a loan on it. |
| `LoanView` | Adds `cancelledAt?: number` and `cancelReason?: "borrower" \| "owner" \| "listing_removed" \| "expired"`. `declineReason` is only included for the owner and the borrower, never for an admin who is not a party. |
| `api.tools.listMine` | Returns `MyToolCard[]`, which is `ToolCard & { pendingRequestCount: number }`. |
| `api.admin.listAllLoans` | Returns `PaginationResult<AdminLoanView>`. `AdminLoanView` is `LoanView & { owner: PublicPerson; borrower: PublicPerson }`. When the admin is not a party, `myRole` is `"admin"` and `counterpart` is the owner. |
| `api.admin.integrationHealth` | Returns `{ outbox: { pending, delivering, delivered, dead }` (counts, capped at 1000 each), `dead: { id, eventId, eventType, loanId, attempts, lastHttpStatus, lastError, updatedAt }[]`, `failures: { id, kind, channel, loanId, workflow, n8nExecutionId, detail, occurredAt }[]`, `lastOverdueFetchAt: number \| null }`. Nullable fields are `null`, not missing. |
| `api.admin.auditFor` | `{ targetTable, targetId }` → `{ id, action, actorId, details, at }[]`, newest first, at most 100. |
| `api.tools.listPublic`, `api.tools.list` | `listPublic` returns only active tools that are not on loan today. Without a category filter, both are ordered by category key in reverse alphabetical order, then newest first within a category. With a filter, they are newest first. Sort on the client if you need a different order. |
| `api.tools.remove` | It is also blocked when a future booking is approved, not only during an active loan. The owner can cancel the booking first (`api.loans.cancel`); a started loan has to be marked returned. |
| `api.loans.cancel` | Also callable by the owner on an `approved` loan whose start date is still in the future. The loan gets `cancelReason: "owner"` and the borrower is sent the usual `loan.cancelled` notification. The owner gets `FORBIDDEN` on a `requested` loan (decline it instead). |
| `api.admin.removeTool` | Cancels pending requests and approved bookings that have not started (`cancelReason: "listing_removed"`, borrower notified). A loan that has already started stays `approved` until it is marked returned. |

## Exported types

`convex/lib/views.ts` exports these types: `Category`, `Condition`, `LoanStatus`, `Role`, `Availability`, `Me`, `PublicPerson`, `DateRange`, `ToolCard`, `MyToolCard`, `ToolDetail`, `LoanView`, `AdminLoanView` and `ActivityItem`.

The `ConvexError` payload type is `AppErrorData = { code, message }`, exported from `convex/lib/errors.ts`. `code` is one of `UNAUTHENTICATED | FORBIDDEN | NOT_FOUND | INVALID_INPUT | CONFLICT | LIMIT`.

## Behaviour the UI should know about

- Call `api.users.ensureCurrent` once after `useConvexAuth().isAuthenticated` turns true. Until it has run, every `user*` function throws `UNAUTHENTICATED` with the message "Finish signing in and try again."
- Admin rights are checked on every call against the current token: the stored role must be `admin` and the token's verified email must still be in `ADMIN_EMAILS`. Removing an address takes effect on that person's next call, and `api.users.me` reports `role: "user"` from then on. A newly added address only becomes admin after `ensureCurrent` runs.
- Date rules for `api.loans.request`, all in UTC: the start date is today or later, the end date is on or after the start date, a loan lasts at most 14 days counting both ends, and the start date is at most 60 days ahead. Disable `ToolDetail.bookedRanges` in the date picker. An approved loan that is overdue and not returned is reported with its `endDate` extended to today, and the server refuses requests and approvals that overlap it.
- A `requested` loan whose start date has passed is expired: it can't be approved, it doesn't block a new request for the same tool, it doesn't count toward the ten open requests, and `ToolDetail.myOpenRequest` ignores it. A cron just after midnight UTC closes it as `cancelled` with `cancelReason: "expired"` (no notification).
- Queries that depend on today's date (availability, `isOverdue`, `conflict`, `bookedRanges`, `listPublic`) re-run at midnight UTC because the same cron touches a clock document they read. No date argument is needed from the client.
- `availability` is one of three values:
  - `"on_loan"`: an approved loan has started and has not been returned, overdue loans included.
  - `"booked"`: there are only future approved loans.
  - `"available"`: there are no approved loans.
- `LoanView.conflict` appears only for the owner on `requested` loans. It is true when the dates overlap an approved loan, which means approving would fail.
- Permissions:
  - Only the owner can call `approve`, `decline` and `markReturned`.
  - The borrower can call `cancel` while the loan is `requested`, or `approved` with a start date still in the future. The owner can call `cancel` only on an `approved` loan with a start date still in the future.
  - Admins have no extra powers over loans.
