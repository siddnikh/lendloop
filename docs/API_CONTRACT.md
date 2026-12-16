# Convex API contract for the frontend

These are the Convex functions the Next.js app calls, with their arguments, return types and the behaviour the UI depends on. The server enforces every rule listed here; the UI only mirrors them.

Import functions with `import { api } from "@/convex/_generated/api"` and types with `import type { ... } from "@/convex/lib/views"`. Dates cross the boundary as `YYYY-MM-DD` strings in UTC. Timestamps are milliseconds since the epoch.

## Functions

"Who" is enforced in Convex. `user` means any signed-in user who has run `ensureCurrent`; `admin` means the stored `users.role` is `"admin"` and the current token's verified email is in `ADMIN_EMAILS` (see "Behaviour the UI should know about").

```
Public (no sign-in)
  api.tools.listPublic        query    { category?: Category }                       → PublicToolCard[]   ({ name, category })
Session
  api.users.ensureCurrent     mutation {}                                            → Me   (sends the welcome notification once; syncs the profile photo from the token's `picture` claim)
  api.users.me                query    {}                                            → Me | null
Onboarding (user)
  api.users.onboarding           query    {}                                         → OnboardingStatus
  api.users.setFirstName         mutation { firstName }                              → null   (1 to 40 characters)
  api.users.setChecklistDismissed mutation { dismissed: boolean }                    → null
  api.users.finishTour           mutation { outcome: "completed" | "skipped" }       → null
Tools (user)
  api.tools.list              query    { category?: Category }                       → ToolCard[]
  api.tools.get               query    { toolId }                                    → ToolDetail
  api.tools.listMine          query    {}                                            → MyToolCard[]
  api.tools.generatePhotoUploadUrl mutation {}                                     → string   (upload URL, 20 per user per hour)
  api.tools.create            mutation { name, category, condition, description, photoStorageId? } → Id<"tools">
  api.tools.update            mutation { toolId, name?, category?, condition?, description?, photoStorageId?: Id<"_storage"> | null } → null   (owner only)
  api.tools.remove            mutation { toolId }                                    → null   (owner only)
Watches (user)
  api.watches.watch           mutation { toolId }                                    → null   (not the owner; idempotent)
  api.watches.unwatch         mutation { toolId }                                    → null   (idempotent)
Notifications (user)
  api.notifications.listMine     query    {}                                         → NotificationView[]   (newest first, at most 30)
  api.notifications.unreadCount  query    {}                                         → number   (capped at 100)
  api.notifications.markRead     mutation { notificationId }                         → null   (own notifications only)
  api.notifications.markAllRead  mutation {}                                         → { marked, remaining }
Loans (user)
  api.loans.request           mutation { toolId, startDate, endDate, note? }         → Id<"loans">   (not the owner)
  api.loans.approve           mutation { loanId }                                    → null   (owner only)
  api.loans.decline           mutation { loanId, reason? }                           → null   (owner only)
  api.loans.cancel            mutation { loanId }                                    → null   (borrower; owner on a future approved booking)
  api.loans.markReturned      mutation { loanId }                                    → null   (owner only)
  api.loans.listMyRequests    query    { status?: LoanStatus }                       → LoanView[]   (as borrower, newest first, at most 100)
  api.loans.listIncoming      query    { status?: LoanStatus }                       → LoanView[]   (as owner, newest first, at most 100)
  api.loans.get               query    { loanId }                                    → LoanView   (parties or admin)
Activity (user)
  api.activity.forLoan        query    { loanId }                                    → ActivityItem[]   (parties or admin)
Admin (admin)
  api.admin.removeTool        mutation { toolId, note? }                             → null
  api.admin.listAllLoans      query    { status?, paginationOpts }                   → PaginationResult<AdminLoanView>
  api.admin.listLenders       query    {}                                            → { id, firstName, imageUrl, memberSince, activeListings, completedLoans, trustedLender }[]
  api.admin.setTrustedLender  mutation { userId, trusted }                           → null
  api.admin.integrationHealth query    {}                                            → see notes
  api.admin.retryOutbox       mutation { outboxId }                                  → null   (dead or unconfirmed rows)
  api.admin.retryAllDead      mutation {}                                            → { retried, remaining }
  api.admin.auditFor          query    { targetTable, targetId }                     → see notes
  api.admin.stats             query    {}                                            → see notes
```

Errors are thrown as `ConvexError<AppErrorData>`. Show `err.data.message` and branch on `err.data.code`: `UNAUTHENTICATED` goes to sign-in, `NOT_FOUND` shows the 404 view.

## Function and type notes

| Function or type | Notes |
|---|---|
| `ToolDetail` (from `api.tools.get`) | `ToolCard & { removed: boolean; bookedRanges: DateRange[]; blockedRanges: BlockedRange[]; myOpenRequest: LoanView \| null }`. A removed tool is still returned to its owner and to anyone who has a loan on it; anyone else gets NOT_FOUND. `bookedRanges` includes an overdue, unreturned loan extended through today. |
| `LoanView` | `{ id, status, startDate, endDate, isOverdue, myRole, tool: { id, name, category, removed, photoUrl }, counterpart: PublicPerson, requestedAt, decidedAt?, returnedAt?, cancelledAt?, cancelReason?: "borrower" \| "owner" \| "listing_removed" \| "expired", declineReason?, note?, conflict?, lastActivity: ActivityItem \| null }`. `note` is the borrower's request note. `note` and `declineReason` are included only for the owner and the borrower (so in `listIncoming`, `listMyRequests`, `get` and `ToolDetail.myOpenRequest`), never for an admin who is not a party, and no public query returns them. |
| `api.tools.listMine` | Returns `MyToolCard[]`, which is `ToolCard & { pendingRequestCount: number }`. |
| `Me` | `{ id, firstName, role, trustedLender, imageUrl: string \| null }`. Your own uploaded photo, or null. |
| `ToolCard` | `{ id, name, category, condition, description, availability, availabilityDetail, photoUrl, owner: PublicPerson, isMine, watching }`. `PublicPerson` is `{ firstName, trustedLender, imageUrl: string \| null, memberSince: number \| null }`. `imageUrl` is the person's uploaded Clerk photo (always `https://img.clerk.com/...`), or null when they have none; Clerk's generated initials avatar is never sent. `memberSince` is a millisecond timestamp: the users row's `memberSince` override if the demo seed set one, otherwise its `_creationTime`; it is null only for "Former neighbour". Neither field is ever returned by `listPublic`. `photoUrl` is `string \| null`. `watching` is true while the viewer has a watch on the tool that has not fired yet (always false on your own tools). |
| `AvailabilityDetail` | `{ status: "available" \| "on_loan" \| "booked_soon"; backOn?: string; bookedFrom?: string }`. It sits next to the older `availability` string, which is unchanged; `"booked_soon"` is the same state as `availability: "booked"` (only future approved bookings). `backOn` (only with `on_loan`) is the first free day after the current loan and any approved loans that follow it back to back; it is missing while the tool is overdue, because nobody knows when it comes back. `bookedFrom` (only with `booked_soon`) is the next booking's start date. |
| `BlockedRange` | `{ start, end, reason: "booked" \| "overdue" \| "your_request" }`, inclusive, never before today, sorted by start. `booked` is an approved loan (the viewer's own approved loan included); `overdue` is an approved loan past its end date and not returned, blocking today only (requests from tomorrow on are accepted, but the owner can't approve them until the tool is back); `your_request` is the viewer's own open request. No range says who borrowed. Who can change a blocked date: the owner can cancel an approved booking only before its start date (`api.loans.cancel`); once a loan has started nobody can cancel it and only the owner's `markReturned` frees the tool, overdue or not. The borrower of a booking can also cancel it before it starts. Admins can't cancel loans, but removing a listing cancels its future bookings. |
| `PublicToolCard` (from `api.tools.listPublic`) | `{ name, category }`. The spec limits the signed-out list to these two fields, so photos are not sent; the landing page shows a stock photo picked from the name instead. |
| Tool photos | Upload flow: call `api.tools.generatePhotoUploadUrl`, `POST` the file to that URL with its `Content-Type`, read `{ storageId }` from the JSON response, then pass it as `photoStorageId` to `create` or `update`. The file must be JPEG, PNG, WebP, GIF or AVIF (by declared content type) and at most 5 MB, otherwise `INVALID_INPUT`; a file attached to another listing gives `CONFLICT`. On `update`, `null` removes the photo, a new id replaces it, and leaving it out keeps it; the replaced or removed file is deleted. More than 20 upload URLs per user per hour gives `LIMIT`. Upload URLs expire after an hour. |
| `api.watches.watch` | "Notify me". The owner gets `FORBIDDEN`, a removed tool `NOT_FOUND`, and more than 100 active watches `LIMIT`. When the tool becomes free again (a loan on it is returned, or an approved booking is cancelled, and the tool is not out with someone else), each watcher gets one in-app notification and one Discord message, and the watch is marked fired (`watching` turns false). Calling `watch` again re-arms it. |
| `NotificationView` | `{ id, kind, toolId: Id<"tools"> \| null, loanId: Id<"loans"> \| null, title, body, link, createdAt, readAt: number \| null, person: { firstName, imageUrl: string \| null } \| null }`. `person` is the other party on the loan, or the lender for `tool_available`; null for `welcome`. `kind` is one of `tool_available`, `welcome`, `loan_requested` (to the lender), `loan_approved`, `loan_declined` (to the borrower; the body carries the decline reason, which nobody else is sent), `loan_cancelled` (to the other party), `loan_starts_tomorrow`, `loan_due_tomorrow`, `loan_overdue` (to the borrower, at most one of each per loan per UTC day) and `loan_returned` (to the borrower). `link` is an app path (`/tools/<id>`, `/loans/<id>`, or `/tools` for the welcome). Title and body are written by the server; render unknown kinds generically. |
| `OnboardingStatus` | `{ steps: { key: "name" \| "list" \| "borrow" \| "watch" \| "tour", done }[], doneCount, total, complete, checklistDismissed, tourCompleted, autoStartTour }`, exported from `convex/users.ts`. Progress comes from real rows: any listing, any loan as borrower, any watch, and a completed tour. The `name` step appears only while the first name is the "Neighbour" fallback. `autoStartTour` is true only for accounts that got the welcome and haven't finished or skipped the tour, so accounts created before onboarding never get it automatically. |
| `api.notifications.markAllRead` | Marks up to 200 per call; `remaining` is true when more are left. |
| `api.admin.listAllLoans` | Returns `PaginationResult<AdminLoanView>`. `AdminLoanView` is `LoanView & { owner: PublicPerson; borrower: PublicPerson }`. When the admin is not a party, `myRole` is `"admin"` and `counterpart` is the owner. |
| `api.admin.integrationHealth` | Returns `{ outbox: { pending, delivering, delivered, dead, unconfirmed }` (counts; the first four are capped at 1000 each, `unconfirmed` at 20), `dead: OutboxSummary[]`, `unconfirmed: OutboxSummary[]`, `failures: { id, kind, channel, loanId, workflow, n8nExecutionId, detail, occurredAt }[]`, `lastOverdueFetchAt: number \| null }`, where `OutboxSummary` is `{ id, eventId, eventType, loanId, attempts, lastHttpStatus, lastError, updatedAt }`. `unconfirmed` lists delivered rows that n8n never confirmed as posted to Discord (at most 20). `failures` lists open failures; a dead delivery's failure is removed when an admin retries it, and recorded again (with a new ops alert) if the retry fails too. Nullable fields are `null`, not missing. |
| `api.admin.retryOutbox` | `{ outboxId }` → `null`. Accepts a `dead` row, or a `delivered` row listed in `unconfirmed` (shown as "Resend"). Any other row throws `CONFLICT`. |
| `api.admin.retryAllDead` | `{}` → `{ retried: number, remaining: boolean }`. Re-queues up to 100 `dead` rows; `remaining` is true when more are left. Unconfirmed rows are not included. |
| `api.admin.stats` | `{}` → `{ capped, neighbours: { total, newLast7Days }, listings: { total, byCategory: { category, count }[] }, requests: { last7Days, last30Days, weekly: { weekStart, count }[] }, approval: { approved, answered }, replyTime: { averageMs: number \| null, answered }, returns: { onTime, returned }, mostBorrowed: { id, name, category, photoUrl, removed, timesBorrowed }[] }`. Admin only (`FORBIDDEN` otherwise). Each table read is capped at the 2,000 newest rows and `capped` says when that happened. Windows are rolling (last 7 or 30 days); `newLast7Days` counts people whose effective `memberSince` falls in the window, so backdated demo neighbours don't count as new; `weekly` is 8 rolling weeks, oldest first, the last ending now. `answered` counts requests with `decidedAt` (approved or declined, including approved loans later cancelled or returned); expired and withdrawn requests are left out. `approved` is the answered ones that were not declined. `averageMs` is the mean of `decidedAt − requestedAt` over those. `onTime` counts returned loans whose UTC return day is on or before `endDate`. `mostBorrowed` is the top 5 tools by approved or returned loans (ties by name), removed listings included and flagged. `byCategory` covers active listings only, largest first. |
| `api.admin.auditFor` | `{ targetTable, targetId }` → `{ id, action, actorId, details, at }[]`, newest first, at most 100. |
| `api.tools.listPublic`, `api.tools.list` | `listPublic` returns only active tools that are not on loan today. Without a category filter, both are ordered by category key in reverse alphabetical order, then newest first within a category. With a filter, they are newest first. Sort on the client if you need a different order. |
| `api.tools.remove` | It is also blocked when a future booking is approved, not only during an active loan. The owner can cancel the booking first (`api.loans.cancel`); a started loan has to be marked returned. |
| `api.loans.cancel` | Also callable by the owner on an `approved` loan whose start date is still in the future. The loan gets `cancelReason: "owner"` and the borrower is sent the usual `loan.cancelled` notification. The owner gets `FORBIDDEN` on a `requested` loan (decline it instead). |
| `api.admin.removeTool` | Cancels pending requests and approved bookings that have not started (`cancelReason: "listing_removed"`, borrower notified). A loan that has already started stays `approved` until it is marked returned. |

## Exported types

`convex/lib/views.ts` exports these types: `Category`, `Condition`, `LoanStatus`, `Role`, `Availability`, `AvailabilityStatus`, `AvailabilityDetail`, `BlockedRange`, `Me`, `PublicPerson`, `NotificationPerson`, `DateRange`, `ToolCard`, `MyToolCard`, `ToolDetail`, `LoanView`, `AdminLoanView`, `ActivityItem`, `NotificationKind` and `NotificationView`. `PublicToolCard` is exported from `convex/tools.ts`.

The `ConvexError` payload type is `AppErrorData = { code, message }`, exported from `convex/lib/errors.ts`. `code` is one of `UNAUTHENTICATED | FORBIDDEN | NOT_FOUND | INVALID_INPUT | CONFLICT | LIMIT`.

## Behaviour the UI should know about

- Call `api.users.ensureCurrent` once after `useConvexAuth().isAuthenticated` turns true. It takes the first name from the token's given name. A new user without one is called "Neighbour", and an existing user keeps their stored name when a later token has none. Until it has run, every `user*` function throws `UNAUTHENTICATED` with the message "Finish signing in and try again."
- Admin rights are checked on every call against the current token: the stored role must be `admin` and the token's verified email must still be in `ADMIN_EMAILS`. Removing an address takes effect on that person's next call, and `api.users.me` reports `role: "user"` from then on. A newly added address only becomes admin after `ensureCurrent` runs.
- Date rules for `api.loans.request`, all in UTC: the start date is today or later, the end date is on or after the start date, a loan lasts at most 14 days counting both ends, and the start date is at most 60 days ahead. Disable `ToolDetail.blockedRanges` (or the older `bookedRanges`) in the date picker; `blockedRanges` also says why each date is blocked. An approved loan that is overdue and not returned is reported with its `endDate` extended to today, and the server refuses requests and approvals that overlap it.
- A `requested` loan whose start date has passed is expired: it can't be approved, it doesn't block a new request for the same tool, it doesn't count toward the ten open requests, and `ToolDetail.myOpenRequest` ignores it. A cron just after midnight UTC closes it as `cancelled` with `cancelReason: "expired"` (no notification).
- Queries that depend on today's date (availability, `isOverdue`, `conflict`, `bookedRanges`, `listPublic`) re-run at midnight UTC because the same cron touches a clock document they read. No date argument is needed from the client.
- `availability` is one of three values:
  - `"on_loan"`: an approved loan has started and has not been returned, overdue loans included.
  - `"booked"`: there are only future approved loans.
  - `"available"`: there are no approved loans.
- `LoanView.conflict` appears only for the owner on `requested` loans. It is true exactly when approving would fail: the dates overlap an approved loan, or another approved loan on the tool is overdue and not yet returned. Nobody knows when an overdue tool will come back, so no other booking on that tool can be approved until the owner marks the overdue loan returned. Borrowers can still request dates from tomorrow on, and those requests wait with `conflict: true`.
- Permissions:
  - Only the owner can call `approve`, `decline` and `markReturned`.
  - The borrower can call `cancel` while the loan is `requested`, or `approved` with a start date still in the future. The owner can call `cancel` only on an `approved` loan with a start date still in the future.
  - Admins cannot approve, decline, cancel or return anyone's loan. Removing a listing (`api.admin.removeTool`) does cancel its pending requests and future approved bookings, as described above.
