# LendLoop polish plan: cute, but grown-up

> **Superseded on casing:** this plan moved headings to Title Case. LendLoop now uses sentence case everywhere (see `design/DESIGN.md` §3 rule 2). The navigation has also been renamed since: "My Listings", "My Requests" and "Incoming Requests" are now "My tools", "Borrowing" and "Lending". The rest of the plan is kept as written, as a record of the work.

This plan turns a clean but plain app into a warm consumer product without losing speed, accessibility or the one-yellow brand. It has five parts: the direction (§1), owner prerequisites that sit outside the code tracks (§2), per-screen findings with screenshots (§3), the shared primitives contract (§4), and three tracks with disjoint file ownership (§5–§7).

Screenshots live in `/private/tmp/claude-501/s/269148638430/scratchpad/audit/`. File names follow `{user}-{screen}-{d|m}-{light|dark}.png` (d = 1280px, m = 390px), `flow-*.png` for interaction states and `vp-*.png` for viewport-only mobile captures. Full-page mobile captures paint the fixed tab bar mid-page, so overlap claims below were checked against the `vp-*` shots. The Next.js dev pill ("N / 1 Insight") in the screenshots is dev-only and not a finding.

**Design read:** a consumer web app for neighbours (Operate mode in the app, Persuade mode on the landing page), with a warm, plain-spoken language that gets its charm from shape, illustration and a few earned moments. It stays on shadcn/ui with one marigold yellow.

---

## 1. Direction: seven principles

1. **Charm lives in the details, never in the information.** Status, dates, names and actions stay plain, scannable and literal. Personality goes into shapes, illustration, avatars, empty states and three celebration moments. A reviewer grading "practicality" should never have to decode a joke to find out whether a loan is overdue.

2. **Soft, consistent shapes (one documented shape rule).** Buttons, chips, badges, tabs and avatars are full pills. Inputs and selects use 14px. Cards use 20px. Dialogs and sheets use 28px, with only the top corners rounded on mobile sheets. Inner wells follow `outer radius = inner radius + padding`. Shadows stay warm-tinted (the existing elevation tokens), with no new borders.

3. **Sticker-style status.** Status chips read like stickers stuck on a card: a pill with a 2px `--card` outline ring, a soft level-1 shadow, `font-semibold` labels and the existing state icon. They keep icon, label and colour together (never colour alone), and keep the existing badge token pairs, which already pass AA (6.4:1 or better). When a status changes in place, the chip cross-fades and the icon scales from 0.25 to 1 with a 4px blur, over 300ms with no bounce.

4. **Neighbours have faces.** Every person (lender, borrower, account menu, admin lists) gets a `NeighbourAvatar`: initials on one of four palette tones, chosen deterministically from the name. The tones reuse existing token pairs, so contrast is already verified: requested-wash/ochre, available-green wash/green, secondary/ink, and muted/ink. Marigold is reserved for "You", which always renders as marigold with a ring, so a neighbour never looks like you. This replaces Clerk's purple default avatar, which is off-palette.

5. **Tools have pictures.** Every category gets a spot illustration in the existing illustration style from DESIGN.md §11: a monoline ink drawing over one offset marigold shape. That covers seven categories, including a proper `hand-tools` drawing to replace the Lucide `Hammer` fallback. Cards and the tool page use this art in place of the small icon tile, so the board looks stocked without user photos.

6. **Earned, proportional celebrations.** There are exactly three, each tied to a real milestone and confirmed by the server result, never the click:
   - **The loop closes** (owner marks a tool returned): the two logo rings link and spin once, with a small burst of 8 marigold and ink dots.
   - **Approved** (owner approves): the rings link, with no dots.
   - **First listing** (a user's first tool only): the same burst as the loop closing.

   Each is under 900ms, uses `pointer-events: none` and `aria-hidden`, and the toast carries the meaning. Under `prefers-reduced-motion` nothing animates; the toast alone confirms. "Request sent" gets a calm in-place state change instead of a celebration.

7. **Friendly, specific microcopy.** The copy talks like a helpful neighbour, uses the other person's name, and always says the next step. It follows Title Case for headings and buttons (several headings currently break this; see §3.12). There are no emojis and no exclamation marks. Errors are never cute. Empty states say why the screen is empty, offer one next step, and show an illustration.

Hard constraints that still apply: one marigold (`#FDCD1D`) as a fill with ink text, ochre `#845500` for links and focus, no gradients on surfaces (§3.4 includes an accidental one), WCAG AA for all text, Vercel Web Interface Guidelines, CSS-only motion (no motion library is installed, and none is added), and transform or opacity only, with no `transition: all`.

### Amendments to `design/DESIGN.md` (owned by SHELL)

The direction above deliberately changes these rules. Update the doc so reviewers don't find a contradiction:

| DESIGN.md today | Change to |
|---|---|
| §1 "Personality: neighbourly, practical, trustworthy. Not cute, not corporate." | "Neighbourly, practical, trustworthy, with a little charm. Cute in the details, never in the information." |
| §9 "Motion explains what changed. It never decorates." | Keep, and add: "Three earned celebrations (first listing, approved, loop closed), each under 900ms and off under reduced motion." |
| §7 Radius table (buttons `rounded-md` 10px, cards 16px, dialogs 20px) | The shape rule from principle 2 |
| §13 `ThemeToggle` "In the user menu" via Clerk | A custom account menu (§4, `AccountMenu`) with a Light / Dark / System radio group |
| §15.3 "Request to Borrow … disabled until a range is picked" | Keep it **enabled**: pressing it focuses the date field with an inline hint, which the current code already does. The Vercel guideline ("submit stays enabled until request starts") wins, so don't regress this. |
| §10 Category table (6 categories) | 7 categories, including Hand Tools, with the new art |

---

## 2. Owner prerequisites (outside all three tracks)

These are not app-code changes, and no track should attempt them.

1. **Every demo user is called "Neighbour".** `convex/users.ts:13` falls back to `"Neighbour"` when `identity.givenName` is empty. Clerk knows the real names (the account menu shows "Maya Fernandes" in `flow-user-menu-1280-light.png`), but Convex stores "Neighbour", so the app reads "Waiting for Neighbour", "Lender: Neighbour" and "Neighbour couldn’t lend it this time" (`sam-requests-m-light.png`, `maya-incoming-d-light.png`, `maya-requestspast-m-light.png`). With initials avatars, every face would be the same "N". The likely cause is that the Clerk `convex` JWT template lacks `given_name`, or that the user row is created once and never refreshed. **Fix:** add `given_name` to the JWT template, and have the user upsert refresh `firstName` on sign-in (a backend change for the owner to decide on). Then sign each demo user in once. Until then, SHELL's `personName()` helper (§4) keeps sentences readable.
2. **The default Clerk avatar is purple.** Code track SHELL replaces the `UserButton` trigger (§4 `AccountMenu`), so no dashboard change is required. If the owner prefers to keep Clerk's `UserButton`, the cheaper alternative is to set avatar colours to marigold and ink in Clerk Dashboard → Customization → Avatars.
3. **Incoming request cards can't show the borrower's message.** `LoanView` (in `convex/lib/views.ts`) has no `note` field; only the loan detail has it. DESIGN.md §15.7 promises the quoted message on the card. **Backend follow-up:** add `note` to the owner's `LoanView`. Until then, MINE links to the request page (see §3.9).
4. **Data I left in the dev database.** While testing the request flow, I created one request from Maya for Lena's cordless drill (25–27 Dec) and then cancelled it, which may have queued a Discord notification. I did **not** approve, decline, mark returned or list a tool, to protect the seeded states.

---

## 3. Per-screen findings and changes

Severity: **P0** is a bug or brand break that a reviewer will notice, **P1** is friction or an unclear state, **P2** is polish. The track column says who fixes it.

### 3.1 Global shell (desktop top bar, mobile tab bar)

| Sev | Finding | Evidence | Change | Track |
|---|---|---|---|---|
| P0 | Clerk's default avatar is a purple gradient, the only off-palette colour in the app. The "Theme: System" item cycles three states behind one label, which is unclear. | `flow-user-menu-1280-light.png`, every signed-in shot | Replace `UserButton` with `AccountMenu` (shadcn `DropdownMenu` + `NeighbourAvatar`). It contains the name, "Manage Account" (`clerk.openUserProfile()`), Theme as a 3-option radio group, Admin (admins only) and "Sign Out". If the user has a real photo (`user.hasImage`), show the photo. | SHELL |
| P0 | Two primary "List a Tool" buttons on one desktop view: one in the top bar and one in the page header. | `maya-browse-d-light.png`, `maya-listings-d-light.png` | Keep the top-bar button as the single global primary. On `/tools/new` it should show as current (`aria-current="page"`, outline style), because it is the page you're on. Page headers drop their copy (see 3.4 and 3.7). | SHELL (shell), DISCOVER (Browse header), MINE (Listings header) |
| P1 | On mobile, the top bar shows the page title and the page repeats it as an `h1` right below ("My Requests / My Requests"). | `sam-requests-m-light.png`, `maya-new-m-light.png` | The mobile top bar shows the wordmark lockup (logo + "lendloop") and no title; the page `h1` is the title. | SHELL |
| P1 | `/loans/*` always marks "My Requests" as active and titles the mobile bar "My Requests", even when an owner opens it from Incoming, so it disagrees with the "← Incoming" back link. | `maya-loanpending-m-light.png`, `maya-loanout-m-dark.png` | `activeKey("/loans/…")` returns `null` (no tab highlighted). The mobile title is gone anyway (row above). | SHELL |
| P1 | Inside the shell, the 404 renders a second logo and full-height centring under the app header. | `maya-admin-d-light.png` | Add an `app/(app)/not-found.tsx` that renders only the `EmptyState` (no logo, no `min-h-dvh`). The root `app/not-found.tsx` stays standalone for signed-out 404s (`out-notfound-m-light.png` is fine). | SHELL |
| P2 | Toasts are plain white boxes with a small close button. | `flow-request-sent-1280.png`, `flow-cancel-done-1280.png` | Theme Sonner: `rounded-2xl`, level-4 shadow, the success icon in a 24px marigold circle with an ink check, and the error icon in the overdue tone. Keep `aria-live`, the durations (4s success, 6s undo, errors persistent) and the positions. | SHELL |
| P2 | Count badge on "Incoming Requests" is good. Mobile centre "List" button is good. | `sam-incoming-m-dark.png` | Keep both. Add a `--card` ring to the count badge so it reads as a sticker over the icon. | SHELL |

### 3.2 Clerk sign-in (modal and hosted page)

| Sev | Finding | Evidence | Change | Track |
|---|---|---|---|---|
| P0 | Signed-out deep links (`/tools`, or a Discord notification link to `/loans/…`) redirect to Clerk's **hosted** page, which ignores the app's `appearance`: a purple button, no brand, no dark mode. | `out-tools-d-light.png` | Add an in-app route `app/sign-in/[[...sign-in]]/page.tsx` that renders `<SignIn />` on a branded split layout (logo, tagline, `hero-fallback` art on desktop). Pass `signInUrl="/sign-in"` to `ClerkProvider` and `clerkMiddleware(…, { signInUrl: "/sign-in" })` in `proxy.ts`, so `auth.protect()` keeps the return URL. Do the same for `/sign-up` if sign-up is enabled. | SHELL |
| P0 | In the modal, "Sign up" is marigold text on white (about 1.5:1, which fails AA), because Clerk uses `colorPrimary` for links. | `flow-clerk-modal-1280-light.png` | Move the appearance object to `lib/clerk-appearance.ts`. Set `colorPrimary` marigold and `colorPrimaryForeground` ink, but style links (`footerActionLink`, `formFieldAction`, `identityPreviewEditButton`) with `var(--link)`. Map `colorBackground`, `colorText`, `colorTextSecondary`, `colorInputBackground` and `colorNeutral` to the CSS token variables so the modal follows light and dark. Set `fontFamily` and `borderRadius` to the shape rule, and `layout.logoImageUrl: "/brand/logo-mark.svg"`. If CSS variables don't resolve in this Clerk version, use `@clerk/themes`'s `shadcn` theme (add the dependency) with the same link override. | SHELL |
| P2 | The modal's "Continue ▸" button has a tiny triangle and a gradient-like sheen. | `flow-clerk-modal-1280-light.png` | Set `elements.formButtonPrimary` to a flat marigold fill with ink text and a full pill, with no shadow sheen. | SHELL |

### 3.3 Landing (`/`, signed out)

| Sev | Finding | Evidence | Change | Track |
|---|---|---|---|---|
| P1 | The tool board looks like clickable cards (shadow, rounded), but nothing happens on click. | `out-landing-d-light.png` | Restyle the cards as "stickers" on a board: category art, name and category, a flat `bg-card` with a level-1 shadow and no hover lift. Wrap the whole board in a single sign-in affordance: the "Sign in to see all {n} tools" row is always shown (not only when there are more than 12 tools). | DISCOVER |
| P1 | On mobile, the board is a single column of 10 tall cards, so "How it works" sits about 3 screens down. | `out-landing-m-dark.png`, `vp-landing-scrolled-390.png` | Use a 2-column compact grid below 480px (art on top, name below, category muted) and show at most 8 tools on mobile. | DISCOVER |
| P1 | The hero art takes the whole second screen on mobile below the CTA. | `out-landing-m-dark.png` | Cap the art at 200px tall on mobile and play the one-shot `LoopRings` entrance inside the hero (rings link once, 600ms, off under reduced motion). | DISCOVER |
| P2 | "How it works" headings lack charm, and the numbers are plain discs. | `out-landing-d-light.png` | Give each step a small spot illustration: a box going up (List), a calendar (Request), rings closing (Return). Keep the hairline layout. Rename the heading "How It Works" and the board heading "In the Loop Right Now" (Title Case). | DISCOVER |
| P2 | Dark mode: category tiles are a muddy umber. | `out-landing-m-dark.png` | Fixed globally by the new `CategoryArt` dark treatment (§4). | SHELL |

### 3.4 Browse (`/tools`)

| Sev | Finding | Evidence | Change | Track |
|---|---|---|---|---|
| P0 | The selected "All" chip renders as a **yellow-to-transparent gradient**, and "Other" is clipped on desktop. The `fade-x` mask is meant for mobile, but `md:[mask-image:none]` loses to it in cascade order, and the inner row is `w-max`, so it can never wrap. | `maya-browse-d-light.png`, `maya-noresults-d-light.png`, `maya-noresults-d-dark.png` | SHELL turns `.fade-x` into a Tailwind v4 `@utility fade-x` so variants work. DISCOVER changes the class to `max-md:fade-x` and the inner row to `w-max md:w-auto md:flex-wrap`. | SHELL + DISCOVER |
| P0 | The duplicate "List a Tool" primary in the header (see 3.1). | `maya-browse-d-light.png` | Remove the header action on desktop. Keep the category-aware link (`/tools/new?category=…`) by putting it in the empty state instead. | DISCOVER |
| P1 | Desktop cards stack a 48px icon tile over the text, which leaves a lot of empty space and makes the cards look unfinished. On the tent card, "Available · Booked Later" wraps and pushes "Yours" onto its own line. | `maya-browse-d-light.png` (Four-person tent card) | Rebuilt `ToolCard` (SHELL): a `CategoryArt` header band (88px, `rounded-xl` inside a `rounded-2xl` card, padding 8px), then the name, the category and condition, then a footer row with the status sticker on the left and a `NeighbourAvatar` (xs) + first name, or a "Yours" sticker, on the right. "Booked Later" becomes the "Available" sticker plus a small `CalendarClock` icon with an sr-only and tooltip label "Has upcoming bookings", so the footer never wraps. | SHELL |
| P1 | The no-results heading ignores the search term ("No kitchen tools available" when the search was "zzz"). | `maya-noresults-d-light.png` | When `q` is set, the heading reads `No matches for “zzz”` and the body suggests "Check the spelling, or try a broader word like ‘drill’." Keep "Clear Filters" plus "Include On-Loan Tools". | DISCOVER |
| P2 | The results line, the toggle and search are good. | `maya-browse-m-light.png` | Keep them. Make the "Available now only" switch use the marigold fill with an ink thumb (via the SHELL `Switch`). | SHELL |

### 3.5 Tool detail and request (`/tools/[id]`)

| Sev | Finding | Evidence | Change | Track |
|---|---|---|---|---|
| P0 | On mobile, the owner panel's **Edit Tool** and **Delete Tool** buttons collapse to about 24px tall, because `flex-1` sits inside a `flex-col` container (flex-basis 0 in the column direction). The same pattern is in `PendingPanel` ("View Request / Cancel Request"). These are under the 40px minimum hit area. | `vp-owntent-bottom-390.png`, `flow-owntent-390.png` | Stop the buttons getting basis 0 in column layouts, including the `lg:flex-col` range of `OwnerPanel` (see D1). | DISCOVER |
| P1 | On mobile, the request form is at the very bottom of the page, after About, Lender and Bookings. A borrower has to scroll to find the only action, and the owner's actions are just as buried. | `maya-drill-m-light.png`, `vp-drill-bottom-390.png` | Add a mobile `StickyActionBar` holding "Pick Dates" (if there's no range yet), or the range summary + "Request to Borrow". Pressing it scrolls to the form and opens the date sheet. For the owner, the bar holds "Edit Tool". It hides once the in-page form is visible, using an `IntersectionObserver` as in `StickyCta`. | DISCOVER (uses SHELL `StickyActionBar`) |
| P1 | The lender block shows "N" for everyone, and "You" with an "N" avatar for the owner. | `flow-owntent-390.png` | Use `NeighbourAvatar` with `you`. The owner sees "You". | DISCOVER |
| P1 | After the request is sent, the panel swaps text ("Request sent") with no visual change. "Cancel Request" is a ghost button that reads as plain text. | `flow-request-sent-1280.png` | The pending panel gets a calm state: a small `LoopRings state="half"` mark (one ring, waiting for the other), the heading "Request Sent to Lena", the line "You asked for Fri 25 – Sun 27 Dec. You’ll see Lena’s answer in My Requests.", then "View Request" (outline) and "Cancel Request" (outline, sm). There is no confetti. | DISCOVER |
| P1 | The calendar allows "yesterday" for users ahead of UTC. The disabled-before date is `todayUtc()`, so at 00:58 IST on 16 Dec, the 15th is still selectable. | `flow-datepicker-open-1280.png` (15 enabled, 16 marked today) | Add `firstBookableIso()` to `lib/format.ts`, returning the later of the UTC date and the local date, and use it in `DateRangeField`. The server still validates in UTC, so this is a client-side tightening only. | SHELL |
| P2 | Picker styling: "today" and the middle of a range share the same grey; the mobile sheet's calendar sits on a different-coloured rectangle from the sheet; the sheet has no live summary of what's picked. | `flow-datepicker-open-1280.png`, `flow-datepicker-sheet-picked-390.png` | In `ui/calendar`, today gets an ochre dot under the number (not a fill); range ends get a marigold fill with a pill shape; the range middle gets an `--accent` wash; the calendar background is transparent. In `DateRangeField`, the sheet header shows a live line ("Fri 18 – Sun 20 Dec · 3 days") with `aria-live="polite"`. Add a small legend: "● Today", "Greyed out: booked". | SHELL |
| P2 | Headings "About this tool", "Upcoming bookings" and "Request to borrow" are in sentence case. | `maya-drill-d-dark.png` | Title Case: "About This Tool", "Lender", "Upcoming Bookings", "Request to Borrow". | DISCOVER |
| P2 | For the owner, "Booked Dec 20 – 23" doesn't say who booked it or link anywhere. | `flow-owntent-390.png` | For the owner, each booked range links to `/incoming?status=out`. (Borrower names aren't in `ToolDetail`, so don't promise them.) | DISCOVER |

### 3.6 List and edit a tool (`/tools/new`, `/tools/[id]/edit`)

| Sev | Finding | Evidence | Change | Track |
|---|---|---|---|---|
| P0 | The Condition select is 32px tall while the Name input is 44px. `ui/select` has `data-[size=default]:h-8`, which beats the `h-11` class because an attribute variant has higher specificity. The same bug shrinks the admin "Reason" select. | `maya-new-d-light.png` | SHELL: change `SelectTrigger` sizes to `default` = h-10 and add `lg` = h-11. DISCOVER passes `size="lg"`, and MINE passes `size="default"` (admin). | SHELL + DISCOVER + MINE |
| P1 | The live preview shows "Other · Good condition · Neighbour" before anything is picked, which looks like real data. | `maya-new-d-light.png` | Unpicked fields render as dashed placeholder pills ("Pick a category", "Pick a condition"), and the art shows a neutral box. The owner name comes from `personName()`. | DISCOVER |
| P1 | Listing a tool gives no sense of occasion. It navigates to the tool page with a toast. | code: `tool-form.tsx` | If this is the user's first listing (`api.tools.listMine` returned 0 before submit), call `celebrate("first-listing")` and toast "Your first tool is in the loop. Neighbours can request your {tool} now." Otherwise, use the existing toast. | DISCOVER |
| P2 | The category grid of 7 leaves "Other" orphaned in the last row (2 or 3 columns). | `maya-new-m-light.png`, `maya-new-d-light.png` | Use a 4-column grid at sm and above with "Other" last, and on mobile make "Other" span 2 columns. Each option shows the small category art instead of the line icon. | DISCOVER |
| P2 | "Danger zone" is in sentence case. | code | "Danger Zone". | DISCOVER |

### 3.7 My Listings (`/listings`)

| Sev | Finding | Evidence | Change | Track |
|---|---|---|---|---|
| P0 | The duplicate "List a Tool" primary (see 3.1). | `maya-listings-d-light.png` | Remove it from the header; the empty state keeps its CTA. | MINE |
| P1 | Rows are wide and sparse at desktop, and only the name is a link. | `maya-listings-d-light.png` | Make the whole row one link with the menu as a sibling button outside the link, and add the `CategoryArt` thumbnail. On lg screens, use a 2-column grid of rows. | MINE |
| P1 | The summary "3 listed · 0 on loan · 1 request waiting" is a plain grey line. | `maya-listings-d-light.png` | Show it as three stat stickers; "1 request waiting" is a marigold sticker linking to `/incoming`. Hide zero values other than "listed". | MINE |
| P2 | "Available · Booked Later" (see 3.4). | `maya-listings-d-light.png` | Comes from the new `AvailabilityBadge` (SHELL); no MINE work. | SHELL |

### 3.8 My Requests (`/requests`)

| Sev | Finding | Evidence | Change | Track |
|---|---|---|---|---|
| P1 | "Cancel Request" is a ghost button with no visible boundary, so it reads as text and floats at the bottom of the card. | `sam-requests-m-light.png`, `maya-requestspast-d-light.png` | `CancelRequestButton` defaults to `variant="outline" size="sm"` (SHELL). MINE places it in the card footer, right-aligned on sm and above. | SHELL + MINE |
| P1 | Past rows repeat the status as body text ("Cancelled" under a Cancelled sticker). | `maya-requestspast-m-light.png` | Show context text only when it adds something (a reason, who cancelled, an expiry). Plain "Cancelled" is dropped. | MINE |
| P1 | Tab empty states are a bare bold sentence ("Nothing active right now."). | `maya-incominghist-m-light.png` | Use `EmptyState size="compact"` with a small illustration and one action. Active: "Nothing on the go" / "Find something to borrow." / **Browse Tools**. Past: "No past requests yet" / "Finished, declined and cancelled requests end up here." | MINE |
| P2 | Each row only implies the next step. | `sam-requests-m-light.png` | Add a `LoanJourney` mini-stepper per active row (Requested → Approved → With you → Returned; §4). Phrase the next step with the name: "Waiting for Lena to reply", "Pick it up from Lena on Sun 20 Dec", "Due back to Lena on Wed 23 Dec". Use `personName()` throughout. | MINE |

### 3.9 Incoming Requests (`/incoming`)

| Sev | Finding | Evidence | Change | Track |
|---|---|---|---|---|
| P1 | The owner decides without seeing the borrower's message, which is shown only on the loan page. | `maya-incoming-d-light.png` vs `maya-loanpending-m-light.png` | Until `note` is added to `LoanView` (§2.3), add a "View Request" link-button that goes to `/loans/{id}`, and make the tool title a clear link. Once the backend change lands, quote the message inline. | MINE |
| P1 | The "On Loan" tab contains future bookings labelled "Approved · Starts Dec 20", so the tab name is wrong half the time. | `flow-incoming-out-1280.png` | Rename the tab "Lent Out" (it covers booked, on loan and overdue). Sort overdue first, then by start date. | MINE |
| P1 | The borrower appears as text "Borrower: Neighbour". | `maya-incoming-d-light.png` | Use `NeighbourAvatar` (sm) + the name + `TrustedBadge`. | MINE |
| P2 | The "Needs Reply" empty state is bare text. | code | Compact `EmptyState`: "All caught up" / "New requests for your tools land here." / **View My Listings**. | MINE |
| P2 | Approve has no moment. | code: `loan-actions.tsx` | On success, call `celebrate("approved")` from the button's origin and toast "Approved. Sam has been notified." (unchanged copy). The row then leaves "Needs Reply" with the list exit animation (fade and an 8px slide, 150ms). | SHELL (button), MINE (list animation) |

### 3.10 Loan detail (`/loans/[id]`)

| Sev | Finding | Evidence | Change | Track |
|---|---|---|---|---|
| P1 | The due card is a plain sentence ("Starts Sun, Dec 20 · in 5 days"). | `arjun-loan-d-light.png`, `maya-loanout-m-dark.png` | Add a `LoanJourney` (full size) under the header, then the due card. Starts: "Pick-up in 5 days · Sun 20 Dec". On loan: the progress bar plus "Due back in 2 days". Overdue: the overdue tone, with a direct next step for each role. | MINE |
| P1 | Approve and Decline on mobile are mid-page; Mark Returned likewise. | `maya-loanpending-m-light.png` | Put the role's primary actions in the `StickyActionBar` on mobile. | MINE |
| P2 | The people line is text only ("You’re lending it to Neighbour"). | `arjun-loan-d-light.png` | Show two overlapping `NeighbourAvatar`s (lender and borrower), shaped like the logo rings, then the sentence. | MINE |
| P2 | The timeline is solid. The "No automated activity yet" line sits under events, which is fine. | `arjun-loan-d-light.png` | Keep it. Use the sticker style for the Sent / Failed chips. | MINE |
| P2 | Marking a tool returned is the emotional end of the loop, but nothing marks it. | code | `MarkReturnedButton` calls `celebrate("loop-closed")` and toasts "Loop closed. Thanks for lending your {tool}." | SHELL |

### 3.11 Admin (`/admin`): from code only

The admin account is the owner's, so none of this was rendered. These findings come from reading `admin-view.tsx`, `loans-tab.tsx`, `listings-tab.tsx`, `lenders-tab.tsx`, `integration-tab.tsx` and `common.tsx`.

| Sev | Finding | Change | Track |
|---|---|---|---|
| P0 | The "Reason" select in Remove Listing is shrunk to 32px by the same `ui/select` bug as 3.6. | Pass `size="default"` after SHELL's fix. | MINE |
| P1 | The Loans filter has no "Overdue" option, which DESIGN.md §15.9 promises. The backend filters by stored status only. | Add an "Overdue" chip that queries `approved` and filters `isOverdue` client-side, with a note that the list is paginated (loaded rows only). If that's unacceptable, leave it out and note it. | MINE |
| P2 | Lenders and Listings rows show names as plain text. | Use `NeighbourAvatar` in both. | MINE |
| P2 | "Dead Deliveries" is harsh jargon in a neighbourly product. | Rename it "Failed Deliveries" (keep "Unconfirmed" with its existing explanation). | MINE |
| P2 | The Integration numbers use a destructive red for alerts on `bg-card`, which is fine. | Keep. | — |

### 3.12 Copy sweep (all tracks, own files only)

Fix Title Case on every heading and button in your own files. Known instances: "How it works", "In the loop right now", "About this tool", "Upcoming bookings", "Request to borrow", "Danger zone" and "What neighbours will see". Then replace sentences that use a name with `personName(person, role)`, so a missing name reads "the lender" rather than "Neighbour".

---

## 4. Shared primitives contract (SHELL builds; DISCOVER and MINE code against it)

**Contracts first.** SHELL's first task (S0) lands every file below with its final exported signature and a minimal working body. Expect about an hour, and push it as its own commit. DISCOVER and MINE import from the real paths. If they start before S0 lands, they create a throwaway stub in their own folder (`components/screens/discover/_stubs.tsx` for DISCOVER, `components/screens/mine/_stubs.tsx` for MINE) and delete it when S0 lands. No track edits another track's files.

| Primitive | File | Signature | Notes |
|---|---|---|---|
| `NeighbourAvatar` | `components/app/neighbour-avatar.tsx` | `({ name: string; you?: boolean; imageUrl?: string; size?: "xs" \| "sm" \| "md" \| "lg"; className?: string })` | xs=20, sm=28, md=40, lg=56px. Initials come from `personName`. The tone comes from `avatarTone(name)`. `aria-hidden`; the name is always rendered as text beside it. |
| `avatarTone` | `lib/avatar.ts` | `(name: string) => { bg: string; fg: string }` (Tailwind class pair) | Deterministic hash over 4 token pairs: requested-wash/ochre, available-green wash/green, secondary/ink and muted/ink. Marigold is excluded from the pool and reserved for `you`. In dark mode `status-on-loan` equals marigold, so it is not in the pool. S4 checks that the 4 tones are visually distinct in both themes. |
| `personName` | `lib/people.ts` | `(person: { firstName: string }, role: "lender" \| "borrower" \| "neighbour", opts?: { capitalize?: boolean }) => string` | Returns `firstName`, or "the lender" / "the borrower" / "your neighbour" when it equals `FALLBACK_FIRST_NAME`. Export `FALLBACK_FIRST_NAME = "Neighbour"` with a comment that it must match `convex/users.ts`. |
| `CategoryArt` | `components/brand/category-art.tsx` | `({ category: Category; size?: "thumb" \| "card" \| "hero"; className?: string })` | thumb=48px square well, card=88px band, hero=160px. Monoline drawing over a marigold blob. In dark mode, lines are `--foreground` and the blob stays marigold at 90% opacity. Art comes from `svg-assets.ts`, generated by `design/scripts/build-illustrations.ts`. `aria-hidden`. `CategoryTile` stays as-is for small rows. |
| `LoopRings` | `components/brand/loop-rings.tsx` | `({ state?: "apart" \| "half" \| "linked"; animate?: boolean; size?: number; className?: string })` | The logo rings as inline SVG with `currentColor`. With `animate`, the transition to `linked` runs once (transform on a `<g>` with `transform-box: fill-box`). Static under reduced motion. |
| `celebrate` | `lib/celebrate.ts` | `celebrate(kind: "approved" \| "loop-closed" \| "first-listing", opts?: { origin?: HTMLElement \| null }): void` | Imperative. It no-ops on the server and under `prefers-reduced-motion`, so a stub is `export function celebrate() {}`. It dispatches to a `<CelebrationLayer />` that SHELL mounts in `app/layout.tsx` (a fixed layer with `pointer-events: none`, `aria-hidden`, CSS keyframes only, and DOM removal on `animationend`). |
| `StickyActionBar` | `components/app/sticky-action-bar.tsx` | `({ children: ReactNode; visible?: boolean; className?: string })` | Below md only. Sits above the tab bar (`bottom: calc(4rem + env(safe-area-inset-bottom))`), `bg-background/90 backdrop-blur`, level-3 shadow. Sets `inert` when hidden. Adds matching bottom padding to `main` via a `data-sticky-bar` attribute so content is never covered. |
| `EmptyState` (extended) | `components/app/states.tsx` | Adds `size?: "page" \| "compact"` and `secondaryAction?: ReactNode`. Existing props are unchanged. | Compact: a 96px illustration, an `h3` title and `py-8`. |
| `BackLink` | `components/app/back-link.tsx` | `({ href: string; label: string })` | Replaces the two copies in `tool-detail-view.tsx` and `loan-detail-view.tsx`. |
| `LoanJourney` | `components/app/loan-journey.tsx` | `({ loan: Pick<LoanView, "status" \| "startDate" \| "endDate" \| "isOverdue">; size?: "mini" \| "full" })` | 4 steps (Requested, Approved, With Borrower, Returned) as linked ring dots. Declined and cancelled loans show a muted "Ended" end-cap. An `<ol>` with `aria-current="step"`. It lives in SHELL because MINE uses it in three files and admin may reuse it. |
| `StatusBadge` (restyled) | `components/app/status-badge.tsx` | Unchanged props. Adds an internal cross-fade when `status` changes. | Sticker style per principle 3. |
| `AvailabilityBadge` (restyled) | `components/app/tool-card.tsx` | Unchanged props. | "booked" renders "Available" plus a calendar icon with the label "Has upcoming bookings". |
| `ToolCard` (rebuilt) | `components/app/tool-card.tsx` | Unchanged props and exports (`ToolCard`, `ToolCardPreview`, `ToolCardSkeleton`, `TOOL_GRID`). `ToolCardPreview` also accepts `category: Category \| null` and `condition: Condition \| null` for placeholders. | See 3.4. |
| `SelectTrigger` sizes | `components/ui/select.tsx` | `size?: "sm" \| "default" \| "lg"` → h-8 / h-10 / h-11 | Fixes the specificity bug. |
| `firstBookableIso` | `lib/format.ts` | `(now?: number) => string` | `max(todayUtc(now), localTodayIso(now))`. |
| `fade-x` utility | `app/globals.css` | `@utility fade-x { … }` | So `max-md:fade-x` works. |
| `clerkAppearance` | `lib/clerk-appearance.ts` | `export const clerkAppearance: Appearance` | Used by `app/layout.tsx`. |

The loan-action buttons in `components/app/loan-actions.tsx` keep their props. SHELL adds the celebrations and the outline default for `CancelRequestButton`, so MINE gets the changes without touching that file.

---

## 5. Track SHELL: brand, shell and shared pieces

**Owns:** `app/layout.tsx`, `app/globals.css`, `app/error.tsx`, `app/not-found.tsx`, `app/(app)/layout.tsx`, **new** `app/(app)/not-found.tsx`, **new** `app/sign-in/**` (and `app/sign-up/**` if used), `app/manifest.ts`, `app/icon.svg`, the app's favicon and image files, `components/app/**`, `components/brand/**`, `components/ui/**`, `components/providers/**`, `lib/**`, `proxy.ts`, `package.json`, `bun.lock`, `public/**`, `design/**` (DESIGN.md, tokens, scripts, assets, this plan).

Ordered tasks:

1. **S0: Contracts.** Land every §4 file with its final signature and a minimal body.
   *Accept:* `bun run typecheck` passes; DISCOVER and MINE can import every name in §4.
2. **S1: Shape and tokens.** Apply principle 2 in `globals.css` and `ui/button`, `ui/input`, `ui/textarea`, `ui/select` (the size fix), `ui/tabs`, `ui/dialog`, `ui/alert-dialog`, `ui/sheet` and `ui/popover`. Turn `fade-x` into an `@utility`. Update DESIGN.md (§1 amendments) and re-run `bun run check` in `design/scripts`.
   *Accept:* every button, chip and tab is a pill; inputs and selects in a form share a height (`maya-new-d-light.png` re-shot shows Name and Condition both at 44px); the contrast check passes; there is no `transition: all` in the diff.
3. **S2: Clerk.** Add `lib/clerk-appearance.ts`, the `app/sign-in` route, `signInUrl` on `ClerkProvider` and in `proxy.ts`, and the `AccountMenu` replacing `UserButton`.
   *Accept:* signed-out `/tools` lands on the in-app sign-in page and returns to `/tools` after signing in. The modal's links measure at least 4.5:1 in light and dark. There is no purple anywhere in the signed-in or signed-out screenshots. Theme is a 3-option radio group with the current choice checked. "Sign Out" returns to `/`.
4. **S3: Shell fixes.** The mobile top bar shows the wordmark instead of the page title; `/loans` doesn't highlight a nav item; the "List a Tool" button shows as current on `/tools/new`; add `app/(app)/not-found.tsx`; the count badge gets its sticker ring.
   *Accept:* no screen shows the same title twice on mobile, and the in-shell 404 shows one logo (the header's).
5. **S4: Identity primitives.** Build out `NeighbourAvatar`, `avatarTone` and `personName`.
   *Accept:* the 4 tones each pass 4.5:1 and are distinct in light and dark, with the numbers added to the DESIGN.md contrast table; unit tests in `tests/node/people.test.ts` and `tests/node/avatar.test.ts` (fallback → role phrase; same name, same tone) run and pass with `bun run test`. Vitest only includes `tests/node/**` and `tests/convex/**`, so co-located tests would silently never run.
6. **S5: Category art.** Extend `design/scripts/build-illustrations.ts` with 7 category spots, including the new hand-tools art. Regenerate `svg-assets.ts` and build `CategoryArt`.
   *Accept:* `preview.html` shows all 7 in light and dark; the Hand Tools art no longer uses Lucide.
7. **S6: Cards and status.** Restyle `StatusBadge` (sticker style + cross-fade), `AvailabilityBadge`, and rebuild `ToolCard`, `ToolCardPreview` and `ToolCardSkeleton`.
   *Accept:* on Browse at 1280px and 390px in light and dark, no card footer wraps, the skeleton matches the card's size (no layout shift when data lands), and every status still shows icon + label.
8. **S7: Motion and celebrations.** Build `LoopRings`, `celebrate` + `CelebrationLayer`, the Sonner theme, and wire `celebrate` into `ApproveButton` and `MarkReturnedButton`, after a successful result only. Make `CancelRequestButton` default to outline sm. Update the "loop closed" toast copy.
   *Accept:* with `prefers-reduced-motion: reduce` emulated, no celebration DOM is created; without it, the layer is removed after the animation (at most 900ms); a failed mutation never celebrates.
9. **S8: Pickers and forms.** Use `firstBookableIso` in `DateRangeField`, add the calendar day styling, the sheet's live summary and legend, and build `StickyActionBar` and `LoanJourney`.
   *Accept:* at 00:30 local time in a UTC+ timezone, yesterday is disabled; the sheet announces the picked range; `StickyActionBar` never covers the focused element (tab through the request form on mobile).
10. **S9: Final shell sweep.** Check `app/error.tsx` and the setup screen for the shape rule and Title Case, and update DESIGN.md's component table.

## 6. Track DISCOVER: landing, browse and the tool screens

**Owns:** `app/(public)/**`, `components/landing/**`, `app/(app)/tools/**`, `components/screens/browse-view.tsx`, `components/screens/tool-detail-view.tsx`, `components/screens/tool-form.tsx`, new `components/screens/discover/**`.

Ordered tasks:

1. **D1: Bug fixes first (needs no new primitives).** Fix the collapsed buttons: in `OwnerPanel`, whose container is `flex-col sm:flex-row lg:flex-col xl:flex-row`, drop `flex-1` from the buttons and give the container `*:basis-auto sm:*:flex-1 lg:*:flex-none xl:*:flex-1` (or simply `flex-auto`), so the buttons never get basis 0 in a column; in `PendingPanel` (no `lg:flex-col`), `sm:flex-1` is enough. Change the chip row to `max-md:fade-x` and `md:w-auto md:flex-wrap` (it's harmless before SHELL's `@utility` lands, which completes the fix). Remove the Browse header's duplicate "List a Tool" button. Fix Title Case per 3.12.
   *Accept:* re-shot at 390px and at 1100px (the lg column layout), both panels' buttons are at least 40px tall; at 1280px, "All" is a solid marigold pill and "Other" is fully visible; Browse has one primary button.
2. **D2: Browse.** Make the no-results copy query-aware and put the category-aware "List a Tool" in the empty state. Use the SHELL `Switch` styling (no code needed, it comes from `ui/switch`).
   *Accept:* searching "zzz" in Kitchen says `No matches for “zzz”` and offers Clear Filters.
3. **D3: Tool detail.** Add `NeighbourAvatar` for the lender, the calm pending state with `LoopRings state="half"`, the outline Cancel button, owner booking links, and the mobile `StickyActionBar` (Pick Dates → opens the sheet; Request to Borrow once dates are picked).
   *Accept:* on a 390×844 viewport, the request action is reachable without scrolling. After sending, the panel shows "Request Sent to {name}", with no confetti. The bar hides when the in-page form is in view.
4. **D4: List and edit form.** Pass `size="lg"` to the select, add placeholder pills in the preview, a 4-column category grid with art, and the first-listing celebration.
   *Accept:* a user with zero listings sees the celebration once; a second listing doesn't trigger it; with reduced motion, only the toast appears.
5. **D5: Landing.** Restyle the board as stickers with `CategoryArt thumb`, use a 2-column mobile grid capped at 8, always show the sign-in row, cap the hero art at 200px on mobile, add the one-shot `LoopRings`, and add the step illustrations.
   *Accept:* at 390×844, "How It Works" starts within about 2.5 screens (down from about 4); the hero still fits in the first viewport with the CTA visible; there is still no owner data on the public board (Convex `listPublic` is unchanged).

## 7. Track MINE: my listings, requests, incoming, loans and admin

**Owns:** `app/(app)/listings/**`, `app/(app)/requests/**`, `app/(app)/incoming/**`, `app/(app)/loans/**`, `app/(app)/admin/**`, `components/screens/listings-view.tsx`, `components/screens/requests-view.tsx`, `components/screens/incoming-view.tsx`, `components/screens/loan-detail-view.tsx`, `components/screens/loan-row.tsx`, `components/screens/admin/**`, new `components/screens/mine/**`.

Ordered tasks:

1. **M1: Bug fixes and copy.** Remove the duplicate "List a Tool" from the My Listings header, rename "On Loan" → "Lent Out", drop redundant status text in past rows, and pass `size="default"` to the admin select.
   *Accept:* one primary button per view; the past-requests row for a plain cancellation has no "Cancelled" body text.
2. **M2: People.** Use `NeighbourAvatar` and `personName` in `loan-row.tsx`, the loan detail (two overlapping avatars) and the admin lenders and listings rows.
   *Accept:* with the current "Neighbour" data, no sentence reads "Waiting for Neighbour"; it reads "Waiting for the lender to reply".
3. **M3: Rows.** Make the whole `LoanRow` and listing rows one link each, with action buttons as siblings outside the link. Add the footer action placement, the `LoanJourney size="mini"` on active rows, the listings stat stickers, the 2-column listings grid at lg, and the "View Request" link on incoming rows.
   *Accept:* keyboard tab order per row is: row link, then each action. No nested interactive elements (check with an axe or Lighthouse run).
4. **M4: Empty states.** Use compact `EmptyState` with illustration and one action for every tab (Active, Past, Needs Reply, Lent Out, History, and the admin tabs).
   *Accept:* no tab shows bare text when empty; loading never shows empty copy.
5. **M5: Loan detail.** Add `LoanJourney size="full"`, the due card copy per role, the sticker chips in the timeline, and a mobile `StickyActionBar` for the role's primary actions.
   *Accept:* in the owner's view of a requested loan at 390px, Approve and Decline are visible without scrolling; the celebration fires on Approve and Mark Returned, from SHELL's buttons.
6. **M6: List motion.** When an incoming row changes tab after approve or decline, it exits with a fade and an 8px slide (150ms); there's no animation on first paint.
   *Accept:* reduced motion makes the exit instant.
7. **M7: Admin polish.** Add the "Overdue" filter (client-side, with the paginated caveat), rename "Failed Deliveries", and add avatars.
   *Accept:* admin screens can't be rendered by any track (the owner's account), so verify with `bun run typecheck`, `bun run lint` and the existing tests, then hand the owner a 2-minute checklist: open each tab, toggle Trusted, and open Remove Listing.

---

## 8. Ownership check

Every file in the list from the brief appears in exactly one track:

- **SHELL:** `app/layout.tsx`, `app/globals.css`, `app/(app)/layout.tsx`, `app/error.tsx`, `app/not-found.tsx`, all of `components/app/**` (`app-shell`, `status-badge`, `states`, `tool-card`, `page-header`, `action-button`, `confirm-dialog`, `date-range-field`, `loan-bits`, `loan-actions`, `trusted-badge`, `url-tabs`, `theme-toggle`, `relative-time`, `retryable`, `setup-screen`, `delete-tool-dialog`, `session`, plus the new `neighbour-avatar`, `sticky-action-bar`, `back-link` and `loan-journey`), `components/brand/**`, `components/ui/**`, `components/providers/**`, `lib/**`, and the files that weren't listed: `proxy.ts`, `package.json`, `bun.lock`, `public/**`, `design/**`, `app/manifest.ts`, the app icons, `app/(app)/not-found.tsx` and `app/sign-in/**`.
- **DISCOVER:** `app/(public)/**`, `components/landing/**`, `app/(app)/tools/**`, `browse-view.tsx`, `tool-detail-view.tsx`, `tool-form.tsx`, and **new** `components/screens/discover/**`.
- **MINE:** `app/(app)/{listings,requests,incoming,loans,admin}/**`, `listings-view.tsx`, `requests-view.tsx`, `incoming-view.tsx`, `loan-detail-view.tsx`, `loan-row.tsx`, `components/screens/admin/**`, and **new** `components/screens/mine/**`.
- **No track:** `convex/**` (the backend is frozen; see §2), `n8n/**`, `tests/**` (each track may add new test files under `tests/node/` named after its own module; vitest only runs `tests/node/**` and `tests/convex/**`), `docs/**`, `README.md`.

**Rules:** a new file belongs to the track that owns its directory. Nobody owns `components/screens/` itself, so DISCOVER puts new screen files in `components/screens/discover/` and MINE puts them in `components/screens/mine/`. Only SHELL adds dependencies. Cross-track needs go through the §4 contract, never through editing another track's file.

## 9. Verification for every track

Before calling a track done:

- `bun run typecheck`, `bun run lint` and `bun run test` all pass.
- Re-shoot your screens with `pw/batch.mjs` at 1280px and 390px, light and dark, and compare against the `audit/` originals cited above. Re-shoot with `colorScheme` and `reducedMotion: "reduce"` for any screen with motion.
- Keyboard pass: tab through each changed screen. The focus ring must be visible everywhere and never hidden under a sticky bar.
- No purple, no gradients, no `transition: all`, and no new dependency outside SHELL.

### What this audit did not cover

The admin console was reviewed from code only. Approve, Decline, Mark Returned, Cancel Booking and List a Tool were opened but not submitted, to keep the seeded loans intact; their success paths were read in code. Loading and error states were reviewed in code, not forced in the browser.
