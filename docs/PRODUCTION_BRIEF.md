# If I were shipping LendLoop for real

A short brief on what I would change before real neighbours depend on it. The take-home deliberately follows the brief (n8n for automation, Discord for alerts). These are the calls I'd make once the goal is a product, not a demo. The longer technical list is in [PRODUCTION.md](./PRODUCTION.md).

## 1. Bring in a designer to own the brand

I'd hire a designer to shape the branding for the whole app: logo, illustration style, photography direction, motion and tone. Assets that share one design philosophy and one art direction make the app and the brand feel coherent. Today the pieces are consistent because they come from one token set and a few rules. That's not the same as a brand someone has thought through end to end.

(Although I believe this is believable with smart use of AI **only to a certain limit** I believe human empathises with humans better and a name behind the design)

## 2. Move notifications off n8n onto a queue

n8n is overkill for "a loan changed, tell someone". In production I'd publish events from Convex to a queue and have a small worker send them:

- **Start with Redis** (for example Upstash Redis streams or a Redis-backed job queue). It handles retries, delays and dead letters at this scale, it's cheap, and it's simple to run on serverless.
- **Kafka only when volume demands it.** Many producers and consumers, replaying history, or analytics pipelines reading the same events would justify it. For one neighbourhood app it would be more infrastructure than product.
- **Keep what already works.** The transactional outbox, HMAC signing and idempotency keys stay the same; only the transport changes. Notifications then go to each person (email or push, with opt-outs and quiet hours) instead of a shared Discord channel.

## 3. Move reminders to cron jobs

A daily "who is overdue" check is a scheduled query, not a workflow. I'd run it as a cron job: a Convex cron, or Upstash QStash calling a signed endpoint (QStash is what I use on my other apps). Either one keeps it next to the data, with fewer moving parts and no separate server that has to stay awake. Reminders go out through the same queue as other notifications.

## 4. Move photos to Cloudflare R2 behind its CDN

Photos live in Convex file storage today, which is fine for a demo. For production I'd move them to R2, for three reasons:

- **No egress fees.** Images are the heaviest thing the app serves, and on R2 serving them costs nothing extra.
- **Served from the edge.** Cloudflare's CDN caches photos close to each user, and image resizing can serve a small thumbnail on Browse and the full photo on the tool page. Today the app keeps hand-made thumbnails only for stock photos.
- **Storage that isn't tied to the backend.** Uploads use short-lived presigned URLs, and a sweep cleans up abandoned ones, the same pattern I use on my other apps.

## 5. Payments: pay to request, on the lender's available dates

Lenders could charge a small fee, a deposit, or both. A borrower would pay when they ask for available dates:

- **Pay when asking, charge on approval.** The payment is authorised when the request is sent and only captured when the lender approves. A decline or a cancel before the start releases it automatically.
- **Deposits are held, not charged.** A deposit is held for the loan and released when the lender marks the tool returned.
- **Marketplace payouts.** Use Stripe Connect, or Razorpay Route for India, so lenders get paid out directly and LendLoop never holds their money.
- **Payment events go through the same signed, idempotent pipeline.** A payment webhook can never double-book dates or double-charge.

This changes the product as much as the code. Disputes, refunds, damage and trust between neighbours need policies before they need endpoints.

## 6. Location: who's near you, privately

Lending only works if the drill is a short walk away. I'd add optional location so Browse can show how far away each listing is, in rough bands ("under 1 km away") and sort by distance:

- **Off until you turn it on.** The browser only asks for location when the person taps "Show what's near me", never on first load.
- **Approximate by default.** The app stores a coarse area (for example a ~500 m grid cell or a geohash cut to a few characters), never an exact point. Other people only see a rounded distance band ("under 1 km"), never a pin, an address or a direction.
- **Settings you control.** Show my distance to others: on, approximate only, or off. Hide me from "near me" entirely. Clear my location. Changing these takes effect at once.
- **Exact pickup details stay between two people.** They're shared only after the lender approves, and only with that borrower.
- **Kept out of the pipeline.** Location never goes to n8n, Discord, analytics or logs, and it's deleted with the account.

## 7. Stop bots at the door: passkeys and sign-up protection

Most attacks on small apps are automated now, and AI makes them cheaper. The front door is where I'd spend first:

- **A challenge on sign-up.** Turn on Clerk's bot protection (Cloudflare Turnstile) on the production instance. The CSP already allows it.
- **Passkeys as the main sign-in.** No password to leak, reuse or phish. Once most people have one, limit the email-link fallback, because a phishable fallback keeps the old risk.
- **Rate limits by person and by network.** Per-user limits in Convex on listing, requesting and searching, and per-IP limits at Vercel's firewall on sign-up and public pages.

## 8. Trust between neighbours

Lending a good drill to a stranger needs more than a first name. In the order I'd build it:

- **Verified neighbours.** A verified email to borrow, a light check that someone lives in the area (a one-time code by post, or an invite from an existing neighbour), and lower limits for brand-new accounts.
- **Report and block.** Block a person so they can't see or request your tools. Report a person or listing into an admin review queue with clear outcomes.
- **Reviews after each loan.** Both sides rate the loan once it's returned. Reviews are shown only after both have rated or a week has passed, so nobody rates in retaliation.
- **Abuse signals.** Flag many accounts from one network, bursts of near-identical listings, or one person requesting from every lender at once, for an admin to review.

## 9. Notifications that belong to each person

The shared Discord channel goes away. Each person gets their own notifications:

- **Email or push, their choice**, with a switch per type (requests, approvals, reminders, "it's free again").
- **Quiet hours in their own timezone**, so a 2 am request waits until morning. Reminders respect them too.
- **A daily digest option** for busy lenders, instead of one message per request.

## 10. Your data: export and delete

- **Download my data.** One button that gives a person their listings, loans and notes as a file.
- **Delete my account.** It removes their profile, photos and location, and anonymises their side of past loans so the other person's history still makes sense. A signed Clerk webhook makes sure deleting the sign-in account deletes the LendLoop data too.
- **A plain-language privacy page** that matches what the code actually does, written from the data inventory in [PRIVACY_AND_SECURITY.md](./PRIVACY_AND_SECURITY.md).

## 11. Know it's working: observability and SLOs

- **A few promises, measured.** For example: 99.9% of pages load, 99% of notifications reach the person within 2 minutes, and no reminder is ever more than a day late.
- **Alerts on those promises**, not on every error, sent to a paging tool rather than a chat channel.
- **Security signals alongside them.** Spikes in rejected webhook signatures, failed sign-ins, `LIMIT` errors and new sign-ups are what an automated attacker looks like.

## 12. Safe places to try things: staging and preview deployments

- **A preview for every pull request**, on its own Convex deployment seeded with the demo neighbourhood, so a reviewer can click through a change without touching real data.
- **A staging environment** that mirrors production (its own Clerk instance, n8n or queue, and secrets) for the end-to-end test before each release.
- **Demo and reviewer accounts live only there**, never in the production database.

## 13. An accessibility audit with real people

The UI rules cover a lot, but I haven't tested with assistive technology. I'd run an audit against WCAG 2.2 AA: screen readers on iOS and Android, keyboard-only use, 200% text and reduced motion. Then I'd ask a few neighbours who rely on these tools to borrow something end to end, and fix what they get stuck on.
