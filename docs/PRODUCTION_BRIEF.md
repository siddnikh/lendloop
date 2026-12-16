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

Lending only works if the drill is a short walk away. I'd add optional location so Browse can show how far each listing is ("about 600 m away") and sort by distance:

- **Off until you turn it on.** The browser only asks for location when the person taps "Show what's near me", never on first load.
- **Approximate by default.** The app stores a coarse area (for example a ~500 m grid cell or a geohash cut to a few characters), never an exact point. Other people only see a rounded distance band ("under 1 km"), never a pin, an address or a direction.
- **Settings you control.** Show my distance to others: on, approximate only, or off. Hide me from "near me" entirely. Clear my location. Changing these takes effect at once.
- **Exact pickup details stay between two people.** They're shared only after the lender approves, and only with that borrower.
- **Kept out of the pipeline.** Location never goes to n8n, Discord, analytics or logs, and it's deleted with the account.
