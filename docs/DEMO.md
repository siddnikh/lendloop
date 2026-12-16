# Demo accounts for reviewers

The live demo at **https://lendloop-nu.vercel.app** has three accounts set up for you, in a neighbourhood that already has listings, requests and loans in every state.

| Account | Username | Password |
|---|---|---|
| Alex, a regular neighbour | `tester_user` | shared in the submission email |
| Jordan, an admin | `tester_admin` | shared in the submission email |
| Riya, brand new: see the tour and first steps | `tester_new` | shared in the submission email |

Sign in with the username and password. If Clerk asks for an email code, enter **424242**.

Several reviewers may use the same accounts, so something on the list may already have been done. That's expected. Riya's account is the exception: it is wiped back to brand new every night at 03:00 UTC, so each day starts fresh.

## As Riya (brand new)

- [ ] **Welcome:** after signing in there's a welcome in the bell, and a short tour starts on Browse. It highlights the real screens: search and categories, a tool's quick view and Ask to borrow, Notify me, List a tool, the bell, Lending and Borrowing. Use the buttons or the arrow keys; Escape skips it.
- [ ] **First steps:** the checklist in the Browse sidebar (on a phone, the "First steps" button above the tools) ticks itself off as you list something, ask to borrow something and turn on Notify me. Hide it and it shrinks to a small pill.
- [ ] **Take the tour again** any time from the account menu.
- [ ] **Notifications for real loan events:** ask to borrow one of Alex's tools as Riya, then sign in as Alex and approve or decline it. Each step lands in the other person's bell.

## As Alex

- [ ] **Lending:** approve one pending request and decline another, adding a short reason.
- [ ] **Mark the pressure washer returned.** It's out with Arjun right now.
- [ ] **Find the overdue tent.** Bo was due to bring it back a few days ago, and the request shows as overdue.
- [ ] **Borrowing:** look at a request in each state (pending, approved, on loan, returned, declined with the lender's reason, and cancelled). Cancel the pending kayak request if you like.
- [ ] **Notifications:** the bell has three new requests waiting in Lending and two "free again" alerts, plus older answers to Alex's own requests. Every loan event (a request, an approval or decline, a cancellation, a return, and the day-before and overdue reminders) shows up there.
- [ ] **Browse:** request something, for example the bluetooth speaker or the projector, from tomorrow onwards.
- [ ] **Neighbours have faces:** each lender shows their profile photo and when they joined ("Member since Mar 2025") on the card, the quick view and the tool page. Try searching "driller": it finds the drill, Arjun's impact driver and Lena's screwdriver set.
- [ ] **My tools:** the bar under the title splits Alex's tools into free now, booked ahead and on loan, with the requests waiting one tap away.
- [ ] **Notify me:** Alex is watching Jordan's projector, which is out on loan. Sign in as Jordan, mark it returned, then come back as Alex to see the new alert.

## As Jordan (admin)

- [ ] **Admin dashboard:** there are overdue loans, requests nobody has answered for more than two days, and a recently removed listing (a petrol chainsaw). Below that, Health at a glance shows how the automation is running (notifications sent, the last overdue reminder run), and Stats shows how the neighbourhood uses LendLoop. The loans table's "Last automation" column shows the delivery history for each seeded loan.
- [ ] **Admin tour:** take the tour from the account menu. Admins get three extra steps on the dashboard: Needs your attention, Health and Stats.
- [ ] Remove a listing, or mark a lender as Trusted.
- [ ] **Use the app as a neighbour too.** Jordan has their own listings and a pending request for Alex's tennis rackets.

## Resetting the demo

The seed script (`scripts/seed-demo.ts`) creates all three accounts and is safe to re-run. Riya's account is registered as the one "fresh" account; a daily Convex cron (`seed:resetFresh`, 03:00 UTC) deletes her listings, her loans (including requests other people made on her listings), her watches and notifications, and her onboarding progress. It refuses to touch any other account. To reset by hand:

```bash
bunx convex run seed:resetFresh '{}'                          # Riya, right now
bunx convex run seed:resetOnboarding '{"userId":"<users id>"}' # replay the welcome, tour and checklist for anyone
```

## A note on hosting

In a real production setup, the demo would be hosted separately from production. It would run on its own deployment with its own database and separate access, and reviewer accounts would never share a database with real users. Here, for a take-home, the demo and the app are the same deployment.
