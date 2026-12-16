# Demo accounts for reviewers

The live demo at **https://lendloop-nu.vercel.app** has two accounts set up for you, in a neighbourhood that already has listings, requests and loans in every state.

| Account | Username | Password |
|---|---|---|
| Alex, a regular neighbour | `tester_user` | shared in the submission email |
| Jordan, an admin | `tester_admin` | shared in the submission email |

Sign in with the username and password. If Clerk asks for an email code, enter **424242**.

Several reviewers may use the same accounts, so something on the list may already have been done. That's expected.

## As Alex

- [ ] **Incoming requests:** approve one pending request and decline another, adding a short reason.
- [ ] **Mark the pressure washer returned.** It's out with Arjun right now.
- [ ] **Find the overdue tent.** Bo was due to bring it back a few days ago, and the request shows as overdue.
- [ ] **My requests:** look at a request in each state (pending, approved, on loan, returned, declined with the lender's reason, and cancelled). Cancel the pending kayak request if you like.
- [ ] **Notifications:** there are two unread "free again" alerts in the bell.
- [ ] **Browse:** request something, for example the bluetooth speaker or the projector, from tomorrow onwards.
- [ ] **Notify me:** Alex is watching Jordan's projector, which is out on loan. Sign in as Jordan, mark it returned, then come back as Alex to see the new alert.

## As Jordan (admin)

- [ ] **Admin dashboard:** there are overdue loans, requests nobody has answered for more than two days, and a recently removed listing (a petrol chainsaw).
- [ ] Remove a listing, or mark a lender as Trusted.
- [ ] **Use the app as a neighbour too.** Jordan has their own listings and a pending request for Alex's tennis rackets.

## A note on hosting

In a real production setup, the demo would be hosted separately from production. It would run on its own deployment with its own database and separate access, and reviewer accounts would never share a database with real users. Here, for a take-home, the demo and the app are the same deployment.
