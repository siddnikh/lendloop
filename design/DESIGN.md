# LendLoop design system and UX spec

LendLoop is a neighbourhood tool-lending board. People list the drill, ladder or tent sitting in their shed, neighbours ask to borrow it for a few days, and automated reminders make sure it comes back. This document is the single reference for how the web app looks, reads and behaves. It is written for whoever builds the Next.js app (shadcn/ui, Tailwind v4, Clerk, Convex) and for the reviewers judging "UX and practicality".

**Design read:** a consumer web app for neighbours, built from a warm, plain-spoken, minimal language on shadcn/ui, with one marigold yellow carrying the brand.

**Files in this folder**

| File | What it is |
|---|---|
| `DESIGN.md` | This document |
| `tokens.css` | Drop-in `app/globals.css` for shadcn/ui + Tailwind v4, light and dark |
| `preview.html` | Brand sheet: every lockup on every background, icons, badges, illustrations |
| `assets/` | Logo suite, favicon set, app icon, OG image, icons, illustrations |
| `scripts/` | The generators. `tokens.ts` is the source of truth for colour; run `bun install && bun run build` in `scripts/` to regenerate everything, and `bun run check` to re-run the contrast check |

---

## 1. Brand idea

**The loop.** A tool leaves one house and comes back. Two interlocking rings say that in one glyph: two neighbours, linked by something lent, and a loop that closes when it's returned. The same rings are the "oo" in the wordmark, so the app icon is a quotation of the name rather than a separate idea.

**Why yellow.** Yellow is the colour of tools: tape measures, hard hats, cordless drills, hazard tape. It reads as practical and cheerful at once, which is the feeling of borrowing a neighbour's ladder. We use one marigold (`#FDCD1D`) as a fill behind dark ink, never as text on white, where it fails contrast.

**Personality:** neighbourly, practical, trustworthy, with a little charm. Cute in the details, never in the information: status, dates, names and actions stay plain and literal, while shapes, illustration, avatars, empty states and three earned celebrations carry the personality.

**It must not look like:** a SaaS dashboard, a fintech app, a marketplace with prices, or anything with purple-to-blue gradients.

---

## 2. Logo

Built from the submark up, as outlined SVG geometry (no fonts). Full usage notes are in `assets/logo/colors.md`.

| Lockup | Main file | Variants |
|---|---|---|
| Primary: tile + wordmark | `assets/logo.svg` | `logo/primary/` on-dark, black, white, PNG @1x/@2x/@3x |
| Secondary: stacked | `logo/secondary/logo-stacked.svg` | same set |
| Simplified: wordmark | `logo/simplified/wordmark.svg` | same set |
| Submark: rings on tile | `assets/logo-mark.svg` | `logo/submark/` black, white, rings-only in ink, black, white, yellow |
| Favicon | `assets/favicon.svg` | `favicon/favicon.ico` (16, 32, 48), `favicon-16/32/48.png` |
| App icon | `assets/icon-512.svg` | `favicon/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` (180) |
| Social card | `assets/og-image.svg` | `og-image.png` (1200x630; crawlers need the PNG) |

The favicon is redrawn on a 32px grid with heavier rings and a wider weave gap, not scaled down. At 16px it still reads as two linked rings.

Next.js wiring: put `favicon.ico` and `icon.svg` (copy of `favicon.svg`) in `app/`, `apple-icon.png` from `apple-touch-icon.png`, and reference `icon-192.png`, `icon-512.png` and the maskable icon from `app/manifest.ts`. Set `themeColor` per scheme in the `viewport` export: `#FDFDFA` light, `#12100D` dark.

---

## 3. Voice and microcopy

LendLoop talks like a helpful neighbour: short, specific, in the second person, never cute about failure.

**Rules**

1. **Name the thing.** "Ask to borrow", not "Submit". "Save changes", not "OK". Every button says what happens when you press it.
2. **Sentence case everywhere:** buttons, headings, nav, tabs, badges, categories, dialog titles, page titles and toasts. Capitalise only the first word and proper nouns (LendLoop, Discord), plus nav destinations named in a sentence ("You’ll see the answer in Borrowing"). Title Case read formal, like a SaaS dashboard, and the app was running two systems at once (Title Case buttons beside sentence-case empty states). One rule reads like a person talking and removes edge cases like "Or Book Later Dates". This replaces the earlier Title Case rule.
3. **Second person, active voice.** "You haven't listed anything yet", not "No listings have been created".
4. **Numerals for counts.** "3 days", "12 tools". Dates and times always go through `Intl.DateTimeFormat` in the viewer's locale. Lists show relative times ("2 days ago") with the absolute time in a tooltip and in the `<time dateTime>` attribute.
5. **Typography:** use `…` not `...`, curly quotes and apostrophes (’ “ ”), and a non-breaking space in "LendLoop" lockups and in units (`3&nbsp;days`).
6. **Loading labels end with an ellipsis** and name the action: "Sending request…", "Approving…", "Saving…".
7. **No emojis, no exclamation marks in errors, no "Oops".** Avoid "seamless", "elevate", "unleash", "game-changer".
8. **Brand name:** "LendLoop" in text (wrapped in `translate="no"`); "lendloop" only inside the logo artwork.
9. **Never blame the user.** Say what happened and what to do next.

**Tagline:** Borrow what you need. Lend what you don't.

### Button and action glossary

Use exactly these labels everywhere, so one intent always has one label.

| Intent | Label | In-flight label | Success confirmation |
|---|---|---|---|
| Start auth (signed out) | Sign in to lend or borrow | (Clerk modal opens; deep links go to `/sign-in`) | n/a |
| Create a listing | List a tool | Listing your tool… | Toast: "Listed. Neighbours can ask to borrow your {tool} now." |
| Edit a listing | Save changes | Saving… | Toast: "Changes saved" |
| Delete own listing | Delete tool | Deleting… | Toast with **Undo** (6 s): "{tool} deleted" |
| Request a tool | Ask to borrow | Sending request… | In-place notice "Request sent to {lender}" plus toast "Request sent. We’ll let {lender} know." The request appears in Borrowing |
| Withdraw own request | Cancel request (Cancel booking once approved) | Cancelling… | Toast: "Request cancelled" (or "Booking cancelled. We’ve let {lender} know.") |
| Approve | Approve | Approving… | Row moves to "Approved" with toast: "Approved. We’ve let {borrower} know." |
| Decline | Decline | Declining… | Toast: "Declined. We’ve let {borrower} know." |
| Confirm return | Mark as returned (dialog confirm: "Yes, it’s back") | Saving… | Status badge flips to Returned; the loop-closed celebration plays; toast: "Loop closed. Thanks for lending your {tool}." |
| Admin remove listing | Remove listing | Removing… | Toast: "Listing removed and logged" |
| Admin trust | Mark as trusted | Saving… | Badge appears next to the name; toast: "{name} is now a trusted lender" |
| Admin untrust | Remove badge | Saving… | Toast: "Trusted lender badge removed" |
| Retry after failure | Try again | (re-runs the same request) | Normal success copy |

### Error message pattern

Every error answers: what failed, why (if known), and what to do now, with the action in place.

| Situation | Copy | Action |
|---|---|---|
| Network or 5xx on any write | "Couldn't send your request. Check your connection and try again." (verb changes per action) | **Try again** re-runs the same mutation. Form input is kept. |
| List failed to load | "Couldn't load tools. This is usually a brief connection issue." | **Try again** |
| Dates overlap an existing loan | Inline under the date field: "Those dates overlap another loan. Pick dates after {date}." | Calendar reopens with the clash highlighted |
| End date before start, or range over 14 days | Inline: "Loans can be up to 14 days. Pick an end date on or before {date}." | Focus moves to the date field |
| Request no longer pending (someone acted first) | "This request was already {approved/declined/cancelled}." | List refreshes in place; no retry offered |
| Tool removed while viewing | "This tool is no longer listed. Its owner or a moderator removed it." | **Browse tools** |
| Not allowed (server RBAC said no) | "Only the person lending this tool can do that." / "Only admins can do that." | **Go back** |
| Session expired | "Your session ended. Sign in again to pick up where you left off." | **Sign in**, returns to the same URL |
| Required field empty | Inline: "Add a name so neighbours know what it is." | First invalid field gets focus on submit |
| Offline | Banner: "You're offline. Changes will fail until you reconnect." | Disappears on reconnect |

Technical detail (status codes, Convex error ids) goes to logs, never to the screen. When Convex throws a `ConvexError` with a human sentence, show that sentence; otherwise use the default above.

### Empty state pattern

An empty state says why it's empty and offers the one next step. It never appears while data is still loading.

| Where | Heading | Body | Action | Art |
|---|---|---|---|---|
| Browse, nothing listed yet | No tools in the loop yet | Be the first. List something you'd lend a neighbour. | List a tool | `empty-tools.svg` |
| Browse, filters match nothing | No {category} tools available | Try another category, or include tools that are on loan right now. | Clear filters | `no-results.svg` |
| My tools | You haven’t listed anything yet | Most loops start with a drill, a ladder or a tent. | List a tool | `empty-listings.svg` |
| Borrowing | Nothing borrowed yet | Find something a neighbour has listed and ask to borrow it. Your requests and loans show up here. | Browse tools | `empty-requests.svg` |
| Lending | No one’s asked yet | Requests for your tools land here, and we’ll ping you on Discord too. | Go to My tools | `empty-incoming.svg` |
| Loan activity | Nothing sent yet | Messages and reminders about this loan will show here. | none | none (text only) |
| Admin, any tab with no rows | Nothing to review | No loans match this filter. | Clear filters | none |

---

## 4. Colour

### Roles

| Role (logo system) | Token | Light | Dark | Job |
|---|---|---|---|---|
| Primary: Marigold | `--primary` | `#FDCD1D` | `#FDCD1D` | Primary buttons, selected chips, the mark. Always paired with `--primary-foreground` (ink). |
| Neutral: Paper | `--background`, `--card` | `#FDFDFA`, `#FFFFFF` | `#12100D`, `#1C1915` | Surfaces, about 70% of every screen |
| Accent: Ochre | `--link`, `--ring` | `#845500`, `#A77612` | `#F6CD4B`, `#E3B831` | Links, active nav item, focus ring. Yellow's readable cousin. |
| Dark: Ink | `--foreground` | `#1B1914` | `#F5F3EE` | Text, icons, the dark theme |

shadcn's `--accent` is **not** the brand accent above. It is the quiet hover/selected surface for ghost buttons, menus and command items: a pale yellow wash (`#FBF3D1`) in light, a warm umber (`#322B1A`) in dark.

**Rules**

- **Yellow is a fill, not a text colour, on light backgrounds.** Marigold on paper is 1.48:1. Text on yellow is always ink (11.65:1).
- **One primary button per view.** Secondary actions use `variant="outline"` or `"ghost"`.
- **Links** use `text-link underline-offset-4 hover:underline`. In dark mode links become yellow, which passes there (12.44:1).
- **Neutrals are tinted** toward the yellow hue (oklch hue 75 to 95, chroma 0.003 to 0.016). Never mix in cool slate or zinc greys.
- **No gradients** on UI surfaces. The only "gradient" allowed is a shadow.
- **Status is never colour alone.** Every status badge has an icon and a text label.

### Loan and tool status

| Status | Applies to | Badge tokens | Icon (custom / Lucide equivalent) | Label | Who sees it |
|---|---|---|---|---|---|
| Available | Tool | `status-available` | `available.svg` / `CircleCheck` | Available | Everyone, including signed out |
| Requested | Request | `status-requested` | `requested.svg` / `Clock` | Requested | Borrower, owner, admin |
| On loan (approved) | Tool, loan | `status-on-loan` | `on-loan.svg` / `ArrowRightLeft` | On loan, or "Approved · starts {date}" before the start date | Everyone (tool level shows "On loan until {date}") |
| Overdue | Loan | `status-overdue` | `overdue.svg` / `AlarmClock` | Overdue · {n} days | Borrower, owner, admin only. Other neighbours just see "On loan". We don't shame borrowers in public. |
| Returned | Loan | `status-returned` | `returned.svg` / `Undo2` | Returned | Borrower, owner, admin |
| Declined | Request | `status-declined` | `declined.svg` / `CircleX` | Declined | Borrower, owner, admin |
| Cancelled | Request | `status-declined` | `CircleX` | Cancelled | Borrower, owner, admin |

The On loan badge is the one inverted badge: an ink pill with yellow text in light mode and a yellow pill with ink text in dark. It is the "busy" state people scan for, so it gets the most contrast.

Badge recipe ("sticker"): `inline-flex items-center gap-1.5 rounded-full pl-2 pr-2.5 h-6 text-xs font-semibold bg-status-{x} text-status-{x}-foreground shadow-xs ring-2 ring-card` with a 14px icon (`aria-hidden`), and the label as real text. When a status changes in place, the colours cross-fade and the icon scales 0.25 → 1 with a 4px blur over 300ms; nothing animates on first paint.

**Avatars.** `NeighbourAvatar` shows initials on one of four tones picked deterministically from the name (`lib/avatar.ts`): requested wash/ochre, available wash/green, warm grey (`muted-foreground`/`background`) and terracotta (`warning`/`warning-foreground`). Marigold is reserved for "You", always with a ring. The contrast and distinctness of all five are checked by `scripts/check-contrast.ts` and listed in the table below.

### Tokens

Exact values, generated from `scripts/tokens.ts`. The same values are in `tokens.css`.

<!-- tokens:start (generated by scripts/build-tokens.ts, do not edit by hand) -->

### Light

| Token | Light oklch | Hex |
|---|---|---|
| `--background` | `oklch(0.993 0.003 95)` | `#FDFDFA` |
| `--foreground` | `oklch(0.215 0.01 88)` | `#1B1914` |
| `--card` | `oklch(1 0 0)` | `#FFFFFF` |
| `--card-foreground` | `oklch(0.215 0.01 88)` | `#1B1914` |
| `--popover` | `oklch(1 0 0)` | `#FFFFFF` |
| `--popover-foreground` | `oklch(0.215 0.01 88)` | `#1B1914` |
| `--primary` | `oklch(0.865 0.172 91)` | `#FDCD1D` |
| `--primary-foreground` | `oklch(0.215 0.01 88)` | `#1B1914` |
| `--secondary` | `oklch(0.962 0.016 95)` | `#F6F3E7` |
| `--secondary-foreground` | `oklch(0.215 0.01 88)` | `#1B1914` |
| `--muted` | `oklch(0.967 0.004 90)` | `#F5F4F1` |
| `--muted-foreground` | `oklch(0.47 0.014 75)` | `#605A52` |
| `--accent` | `oklch(0.962 0.045 96)` | `#FBF3D1` |
| `--accent-foreground` | `oklch(0.215 0.01 88)` | `#1B1914` |
| `--link` | `oklch(0.49 0.105 72)` | `#845500` |
| `--destructive` | `oklch(0.54 0.2 27)` | `#C92324` |
| `--destructive-foreground` | `oklch(0.99 0.003 95)` | `#FCFCF9` |
| `--success` | `oklch(0.5 0.12 152)` | `#1A763F` |
| `--success-foreground` | `oklch(0.99 0.003 95)` | `#FCFCF9` |
| `--warning` | `oklch(0.53 0.13 55)` | `#A35303` |
| `--warning-foreground` | `oklch(0.99 0.003 95)` | `#FCFCF9` |
| `--border` | `oklch(0.915 0.008 90)` | `#E5E3DD` |
| `--input` | `oklch(0.87 0.01 90)` | `#D7D4CD` |
| `--ring` | `oklch(0.6 0.12 78)` | `#A77612` |
| `--status-available` | `oklch(0.955 0.045 152)` | `#DBF9E2` |
| `--status-available-foreground` | `oklch(0.42 0.1 152)` | `#135C30` |
| `--status-requested` | `oklch(0.955 0.075 96)` | `#FFF1B7` |
| `--status-requested-foreground` | `oklch(0.45 0.095 72)` | `#754B03` |
| `--status-on-loan` | `oklch(0.265 0.02 75)` | `#2B241A` |
| `--status-on-loan-foreground` | `oklch(0.9 0.135 93)` | `#FDDC6D` |
| `--status-overdue` | `oklch(0.95 0.024 22)` | `#FEE9E7` |
| `--status-overdue-foreground` | `oklch(0.47 0.17 27)` | `#A51F1E` |
| `--status-returned` | `oklch(0.955 0.004 90)` | `#F1F0ED` |
| `--status-returned-foreground` | `oklch(0.44 0.012 75)` | `#56524B` |
| `--status-declined` | `oklch(0.975 0.002 90)` | `#F7F7F5` |
| `--status-declined-foreground` | `oklch(0.5 0.01 75)` | `#67635D` |

### Dark

| Token | Dark oklch | Hex |
|---|---|---|
| `--background` | `oklch(0.175 0.008 80)` | `#12100D` |
| `--foreground` | `oklch(0.965 0.008 95)` | `#F5F3EE` |
| `--card` | `oklch(0.215 0.009 80)` | `#1C1915` |
| `--card-foreground` | `oklch(0.965 0.008 95)` | `#F5F3EE` |
| `--popover` | `oklch(0.225 0.009 80)` | `#1E1B17` |
| `--popover-foreground` | `oklch(0.965 0.008 95)` | `#F5F3EE` |
| `--primary` | `oklch(0.865 0.172 91)` | `#FDCD1D` |
| `--primary-foreground` | `oklch(0.215 0.01 88)` | `#1B1914` |
| `--secondary` | `oklch(0.27 0.012 80)` | `#2A2620` |
| `--secondary-foreground` | `oklch(0.965 0.008 95)` | `#F5F3EE` |
| `--muted` | `oklch(0.255 0.008 80)` | `#25221F` |
| `--muted-foreground` | `oklch(0.72 0.012 85)` | `#A8A49C` |
| `--accent` | `oklch(0.29 0.03 88)` | `#322B1A` |
| `--accent-foreground` | `oklch(0.965 0.008 95)` | `#F5F3EE` |
| `--link` | `oklch(0.86 0.15 91)` | `#F6CD4B` |
| `--destructive` | `oklch(0.68 0.18 25)` | `#F3625D` |
| `--destructive-foreground` | `oklch(0.175 0.008 80)` | `#12100D` |
| `--success` | `oklch(0.74 0.14 152)` | `#5DC47E` |
| `--success-foreground` | `oklch(0.175 0.008 80)` | `#12100D` |
| `--warning` | `oklch(0.76 0.14 60)` | `#F19A4B` |
| `--warning-foreground` | `oklch(0.175 0.008 80)` | `#12100D` |
| `--border` | `oklch(0.3 0.008 80)` | `#302D29` |
| `--input` | `oklch(0.35 0.01 80)` | `#3D3A35` |
| `--ring` | `oklch(0.8 0.15 90)` | `#E3B831` |
| `--status-available` | `oklch(0.29 0.05 152)` | `#16321F` |
| `--status-available-foreground` | `oklch(0.84 0.12 152)` | `#8CE1A4` |
| `--status-requested` | `oklch(0.31 0.06 90)` | `#3C2F04` |
| `--status-requested-foreground` | `oklch(0.9 0.135 93)` | `#FDDC6D` |
| `--status-on-loan` | `oklch(0.865 0.172 91)` | `#FDCD1D` |
| `--status-on-loan-foreground` | `oklch(0.215 0.01 88)` | `#1B1914` |
| `--status-overdue` | `oklch(0.3 0.07 25)` | `#4B1D1B` |
| `--status-overdue-foreground` | `oklch(0.82 0.095 25)` | `#FCACA5` |
| `--status-returned` | `oklch(0.27 0.006 80)` | `#282623` |
| `--status-returned-foreground` | `oklch(0.8 0.01 85)` | `#C1BDB7` |
| `--status-declined` | `oklch(0.23 0.005 80)` | `#1E1D1A` |
| `--status-declined-foreground` | `oklch(0.7 0.01 85)` | `#A19E98` |

### Contrast (WCAG 2.x)

| Pair | Light | Dark | Minimum |
|---|---|---|---|
| body text: `foreground` on `background` | 17.23:1 | 17.13:1 | 4.5:1 |
| text on card: `foreground` on `card` | 17.56:1 | 15.79:1 | 4.5:1 |
| primary button label: `primary-foreground` on `primary` | 11.65:1 | 11.65:1 | 4.5:1 |
| links, active nav: `link` on `background` | 6.28:1 | 12.44:1 | 4.5:1 |
| links on card: `link` on `card` | 6.40:1 | 11.47:1 | 4.5:1 |
| secondary text: `muted-foreground` on `background` | 6.69:1 | 7.65:1 | 4.5:1 |
| secondary text on muted: `muted-foreground` on `muted` | 6.20:1 | 6.37:1 | 4.5:1 |
| secondary text on card: `muted-foreground` on `card` | 6.81:1 | 7.05:1 | 4.5:1 |
| hover surface: `accent-foreground` on `accent` | 15.76:1 | 12.66:1 | 4.5:1 |
| secondary button: `secondary-foreground` on `secondary` | 15.80:1 | 13.56:1 | 4.5:1 |
| error text: `destructive` on `background` | 5.50:1 | 6.07:1 | 4.5:1 |
| destructive button: `destructive-foreground` on `destructive` | 5.45:1 | 6.07:1 | 4.5:1 |
| success text: `success` on `background` | 5.56:1 | 8.74:1 | 4.5:1 |
| success fill: `success-foreground` on `success` | 5.51:1 | 8.74:1 | 4.5:1 |
| warning text: `warning` on `background` | 5.43:1 | 8.56:1 | 4.5:1 |
| warning fill: `warning-foreground` on `warning` | 5.38:1 | 8.56:1 | 4.5:1 |
| focus ring (non-text): `ring` on `background` | 3.93:1 | 10.10:1 | 3:1 |
| badge: `status-available-foreground` on `status-available` | 7.17:1 | 8.89:1 | 4.5:1 |
| badge: `status-requested-foreground` on `status-requested` | 6.70:1 | 9.77:1 | 4.5:1 |
| badge: `status-on-loan-foreground` on `status-on-loan` | 11.41:1 | 11.65:1 | 4.5:1 |
| badge: `status-overdue-foreground` on `status-overdue` | 6.40:1 | 7.77:1 | 4.5:1 |
| badge: `status-returned-foreground` on `status-returned` | 6.81:1 | 8.07:1 | 4.5:1 |
| badge: `status-declined-foreground` on `status-declined` | 5.56:1 | 6.31:1 | 4.5:1 |
| avatar tone 1 (ochre): `status-requested-foreground` on `status-requested` | 6.70:1 | 9.77:1 | 4.5:1 |
| avatar tone 2 (green): `status-available-foreground` on `status-available` | 7.17:1 | 8.89:1 | 4.5:1 |
| avatar tone 3 (warm grey): `background` on `muted-foreground` | 6.69:1 | 7.65:1 | 4.5:1 |
| avatar tone 4 (terracotta): `warning-foreground` on `warning` | 5.38:1 | 8.56:1 | 4.5:1 |
| avatar for You (marigold): `primary-foreground` on `primary` | 11.65:1 | 11.65:1 | 4.5:1 |

<!-- tokens:end -->

---

## 5. Typography

| Role | Family | Loaded with | Why |
|---|---|---|---|
| UI and body | **Geist Sans** | `next/font/google` `Geist` (variable), `--font-geist-sans` | Crisp at 13 to 16px, neutral enough that the yellow and the illustrations carry the personality, has true tabular figures for dates, and is native to the Vercel/Next stack, so it costs nothing to ship. |
| Display (page titles, landing headline) | **Bricolage Grotesque** | `next/font/google` `Bricolage_Grotesque` with `axes: ["opsz"]`, weights 600 to 700, `--font-bricolage` | A grotesque with ink-trap warmth and a slightly hand-made feel, which suits "neighbours" better than another geometric sans. It shares the round, open forms of the monoline wordmark. Used only at 24px and above so it stays a seasoning. |
| Numbers, IDs (admin) | **Geist Mono** | `next/font/google` `Geist_Mono`, `--font-geist-mono` | Loan IDs and audit timestamps in the admin console only |

Inter and serif display faces were ruled out deliberately: Inter reads as "default SaaS", and a serif would push the brand toward editorial or premium craft, which is the wrong register for a tool shed.

**Scale** (mobile → desktop; `rem` at 16px root)

| Token | Use | Size / line height | Weight | Family |
|---|---|---|---|---|
| `display` | Landing headline | 36/40 → 56/60, tracking -0.03em | 700 | Bricolage |
| `h1` | Page title ("My tools") | 28/34 → 32/38, tracking -0.02em | 650 | Bricolage |
| `h2` | Section and card-group title | 20/28 | 600 | Geist |
| `h3` | Card title (tool name) | 16/24 | 600 | Geist |
| `body` | Default text | 16/24 (never below 16px in inputs, so iOS doesn't zoom) | 400 | Geist |
| `small` | Meta, helper text | 14/20 | 400 | Geist |
| `caption` | Badges, timestamps | 12/16 | 500 | Geist |

**Rules:** `text-balance` on headings, `text-pretty` on paragraphs; body copy max `65ch`; `tabular-nums` on dates, counts and the admin table; `antialiased` on `<html>`; no letter-spaced uppercase eyebrows except one on the landing page.

---

## 6. Spacing and layout

- **Base unit 4px** (Tailwind default). Common steps: 8 (tight groups), 12 (inside badges and chips), 16 (card padding on mobile, gaps between fields), 24 (card padding on desktop, gap between cards), 40 and 64 (section spacing).
- **Containers:** app pages `max-w-6xl` (1152px) with `px-4 sm:px-6`; forms and detail pages `max-w-2xl`; the landing hero `max-w-6xl`.
- **Breakpoints:** Tailwind defaults (`sm` 640, `md` 768, `lg` 1024, `xl` 1280). Design and build mobile first at 375px.
- **Tool grid:** `grid gap-4 sm:gap-6 grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`.
- **Safe areas:** the bottom tab bar and sticky action bars add `pb-safe` (`env(safe-area-inset-bottom)`); use `min-h-dvh`, never `h-screen`.
- **Hit areas:** every interactive element is at least 40x40px, and 44x44px on touch. Icon buttons are `size-10`.

## 7. Radius

One shape rule. Concentric wells follow `outer radius = inner radius + padding`.

| Element | Class | Radius |
|---|---|---|
| Buttons, chips, badges, tabs, toggles, avatars, switches | `rounded-full` | pill |
| Inputs, selects, textareas | `rounded-[14px]` | 14px |
| Menu and select items | `rounded-[10px]` / `rounded-xl` | 10–16px (inside a 20px popup with 4–6px padding) |
| Art wells inside cards | `rounded-xl` | 12px (inside a `p-2` card) |
| Cards, popovers, menus, toasts | `rounded-2xl` | 20px |
| Dialogs, sheets | `rounded-4xl` | 28px (top corners only on mobile bottom sheets) |

## 8. Elevation

Shadows replace borders for depth (cards, popovers, buttons); real borders are only for dividers and inputs. Shadows are tinted toward the warm neutral, never pure black on light surfaces.

| Level | Token / class | Use |
|---|---|---|
| 0 | none | Page, list rows, table |
| 1 | `shadow-xs` (`--elevation-1`) | Inputs, outline buttons, category chips: a 1px ring plus 1px lift |
| 2 | `shadow-sm` (`--elevation-2`) | Cards at rest |
| 3 | `shadow-md` (`--elevation-3`) | Card hover, popovers, dropdowns, sticky bars |
| 4 | `shadow-lg` (`--elevation-4`) | Dialogs, drawers, toasts |

In dark mode the same tokens become a light 1px ring plus a deep ambient shadow, because lift shadows disappear on dark surfaces.

## 9. Motion

Motion explains what changed. It never decorates, with one exception: **three earned celebrations** (first listing, approved, loop closed), each under 900ms, fired only after the server confirms, `pointer-events: none` and `aria-hidden`, and off entirely under reduced motion, where the toast alone confirms. "Approved" links the logo rings; "loop closed" and "first listing" also spin the rings once and burst 8 marigold and ink dots. They are triggered with `celebrate(kind, { origin })` from `lib/celebrate.ts` and drawn by `CelebrationLayer` in the root layout.

| Interaction | Animation | Duration / easing |
|---|---|---|
| Button press | `active:scale-[0.96]` (transform only) | 120ms `ease-out-soft` |
| Hover on cards | shadow level 2 → 3 (no movement) | 200ms |
| Popover, dropdown, tooltip | opacity + scale 0.96 → 1 from the trigger's `transform-origin` | 150ms in, 100ms out |
| Dialog | opacity + translateY 8px → 0 | 200ms in, 150ms out |
| Mobile sheet | translateY 2.5rem → 0 + fade | 320ms `ease-out-quint` |
| Toast | slide in from bottom (mobile) / bottom-right (desktop), fade out | Sonner defaults |
| List insert/remove (approve, decline) | fade + 8px slide; exits are shorter and smaller than enters | 200ms in / 150ms out |
| Status change (Requested → Approved) | badge cross-fades, icon scales 0.25 → 1 with 4px blur → 0 | 300ms, no bounce |
| Celebration | rings badge pops in, rings link (and spin once), dots burst | ≤ 850ms, once, never under reduced motion |
| Skeleton | opacity pulse 1 → 0.6 | 1.6s loop |
| Landing hero | stagger headline, subtext, CTA by 100ms (opacity + 12px rise) | 400ms, once |

**Rules:** CSS transitions for anything interactive (interruptible), keyframes only for one-shot entrances; list exact properties, never `transition: all`; animate `transform` and `opacity` only; no animation on first paint of app pages (only the landing hero staggers). Under `prefers-reduced-motion: reduce`, `tokens.css` collapses all durations to near zero, and skeletons stop pulsing (they stay as static grey blocks).

## 10. Iconography

- **UI icons: Lucide** (`lucide-react`), `size-4` inline with text, `size-5` in nav and icon buttons, `strokeWidth={2}` everywhere (the default; don't mix weights). Decorative icons get `aria-hidden`; icon-only buttons get `aria-label`.
- **Custom set** (`assets/icons/`), drawn on Lucide's 24px grid with a 2px round stroke and `currentColor`, so they sit beside Lucide without looking like a second family. Import them as React components with SVGR, or paste the paths into a `components/icons.tsx` file.

| Category | Icon file | Spot art (`illustrations/category/`) |
|---|---|---|
| Power tools | `category/power-tools.svg` | Cordless drill |
| Hand tools | Lucide `Hammer` (small icon only) | Claw hammer and a nail |
| Garden | `category/garden.svg` | Watering can |
| Kitchen | `category/kitchen.svg` | Lidded pot with steam |
| Camping | `category/camping.svg` | Tent beside a pine |
| Cleaning | `category/cleaning.svg` | Spray bottle with bubbles |
| Home appliances | Lucide `Microwave` (small icon only) | Front-loading washing machine |
| Party & events | Lucide `PartyPopper` (small icon only) | Party popper under string lights |
| Sports & outdoors | Lucide `Bike` (small icon only) | Bicycle |
| Other | `category/other.svg` | Open cardboard box |

State icons (`icons/state/`): `available`, `requested`, `on-loan`, `overdue`, `returned`, `declined`, `trusted-lender`, `reminder-sent`. Each maps to a Lucide equivalent (see the status table), so the build can start with Lucide and swap in the custom set later.

**Category art:** `CategoryArt` (`thumb` 48px, `card` 88px band, `hero` 160px) shows the category's spot illustration on a `bg-secondary` well (`bg-muted` in dark, where the marigold shape drops to 90% opacity). It stands in for a photo on every tool card, so the board looks stocked without user uploads (the spec has no images, and photos would add moderation and privacy work). The small `CategoryTile` (icon on `bg-accent`) stays for compact rows and filter chips. Spots are generated by `scripts/build-illustrations.ts`, which also refreshes the `categoryArt` block in `components/brand/svg-assets.ts`.

## 11. Illustration

`assets/illustrations/` holds SVG fallbacks for every place a raster illustration will eventually go: `hero-fallback.svg`, `empty-tools.svg`, `empty-listings.svg`, `empty-requests.svg`, `empty-incoming.svg`, `no-results.svg`, `error.svg`.

Style: a monoline ink drawing (2.5px stroke at 240px wide, round caps) over one offset marigold shape. Lines use `currentColor`, so **inline them** (SVGR) and they follow the theme; as an `<img>` they stay black. Display empty-state art at 160 to 200px wide, centred above the heading, with `aria-hidden` (the heading carries the meaning).

## 12. Design trade-offs

A few common design guidelines pull in different directions here. These are the resolutions:

- **Icons.** Lucide is everywhere, which argues for a custom set, but a fully custom UI icon set is a lot to maintain. The UI uses Lucide, and the category icons are a custom set drawn on Lucide's grid and stroke so the two families match.
- **Landing-page rules** (hero within the viewport, at most 20 words of subtext, one label per CTA intent, at most one eyebrow) apply to the public landing page only. App screens follow product-UI conventions.
- **Palette.** Cream, brass and espresso palettes are an overused default for "warm" products, so they are avoided. The light neutrals are near-white (`#FDFDFA`), not cream, and the ochre (`#845500`) sits outside the brass family. The ink (`#1B1914`) and dark card are close to the "espresso" near-blacks; that's deliberate, because a near-black with a hint of the yellow hue keeps the dark theme in one colour family, and here it carries text and surfaces rather than a cream-and-brass craft look. The yellow is a deliberate brand choice, not a default.

---

## 13. Components

### shadcn/ui components used

`button`, `badge`, `card`, `input`, `textarea`, `label`, `select`, `toggle-group`, `tabs`, `calendar` (react-day-picker, `mode="range"`), `popover`, `drawer` (vaul), `dialog`, `alert-dialog`, `dropdown-menu`, `sheet`, `tooltip`, `skeleton`, `sonner` (toasts), `table`, `avatar`, `separator`, `switch`, `progress`, `scroll-area`, `form` (react-hook-form + zod), `alert`.

### Composite components (app-level, built on shadcn)

| Component | What it is | Notes |
|---|---|---|
| `AppShell` | Top bar (desktop) + bottom tab bar (mobile) + `<main id="main">` with skip link | See section 14 |
| `PageHeader` | `h1`, optional description, primary action on the right (or full-width under the title on mobile) | |
| `ToolCard` | `CategoryArt` band, name (2-line clamp), category · condition, then a footer with the availability sticker and the owner (`NeighbourAvatar` xs + first name + Trusted badge) or a "Yours" sticker | Whole card is one `<Link>`; the footer never wraps (upcoming bookings are a calendar icon, not text). Below 480px the art sits left as an 88px square. `ToolCardPreview` shows dashed "Pick a category / condition" pills for unpicked fields |
| `PublicToolCard` | Category tile, name, category. Nothing else. | Landing page; no owner, no status beyond "available" (the list only includes available tools) |
| `StatusBadge` | `status` prop → token, icon and label | The only way to render status |
| `CategoryFilter` | Horizontally scrolling `ToggleGroup` of chips with icons: All, Power tools, Hand tools, Garden, Kitchen, Camping, Cleaning, Home appliances, Party & events, Sports & outdoors, Other | Single-select, synced to `?category=` |
| `AvailabilityToggle` | `Switch` "Available now only" | Synced to `?available=1` |
| `DateRangeField` | Button showing "Fri 12 – Sun 14 Dec · 3 days" that opens `Calendar mode="range"` in a `Popover` (≥ md) or `Drawer` (< md) | Disabled: past dates, dates already booked, more than 14 days in range |
| `RequestRow` | Tool, counterpart's first name, dates, status, actions | Used in Borrowing, Lending and Admin (mobile) |
| `ActivityTimeline` | Vertical list of loan events with icon, sentence, relative time and delivery state | Loan detail |
| `TrustedBadge` | Shield-check icon + "Trusted lender", `text-link` | Tooltip: "Verified by a LendLoop admin" |
| `EmptyState` | Illustration, heading, body, one action | Copy from the table in section 3 |
| `ErrorState` | `error.svg`, "Couldn't load {thing}", reason, **Try again** | Used by every list's error boundary |
| `ConfirmDialog` | `AlertDialog` naming the object and consequence | For Delete tool, Decline, Remove listing |
| `ThemeToggle` | Light / Dark / System (`next-themes`) segmented control | Landing footer |
| `AccountMenu` | Avatar trigger opening a `DropdownMenu`: name and email, Manage Account (`clerk.openUserProfile()`), Admin (admins only), Theme as a Light / Dark / System radio group, Sign Out (returns to `/`) | Replaces Clerk's `UserButton`; shows the Clerk photo when the user has one |
| `NeighbourAvatar` | Initials on a deterministic tone; marigold with a ring for "You" | `aria-hidden`; the name is always rendered as text beside it |
| `CategoryArt` | Category spot illustration in a well | See section 10 |
| `LoopRings` | The logo rings in `currentColor`, `apart` / `half` / `linked`, with a one-shot link animation | Used in celebrations, the pending request state and the landing hero |
| `LoanJourney` | Requested → Approved → With Borrower → Returned as linked ring dots (`mini` or `full`); declined and cancelled show "Ended" | `<ol>` with `aria-current="step"` |
| `StickyActionBar` | Mobile-only bar above the tab bar for a screen's primary action | Sets `inert` when hidden; pads `#main` and `scroll-padding-bottom` so it never covers the focused element |
| `BackLink` | "← {label}" pill link | Tool and loan detail |

---

## 14. Navigation and app shell

**Routes**

| Route | Screen | Access |
|---|---|---|
| `/` | Landing | Public (signed-in users are redirected to `/tools`) |
| `/tools?category=&available=&q=` | Browse | Signed in |
| `/tools/[id]` | Tool detail + borrow request | Signed in |
| `/tools/new`, `/tools/[id]/edit` | List / edit a tool | Signed in; edit is owner only |
| `/listings` | My tools | Signed in |
| `/requests?status=` | Borrowing (things I asked to borrow) | Signed in |
| `/incoming?status=` | Lending (requests for my tools) | Signed in |
| `/loans/[id]` | Loan detail + activity | Borrower, owner or admin |
| `/admin?tab=loans|listings|lenders&status=` | Admin console | Admin |

Filters, tabs and status segments live in the URL, so every view can be linked and survives refresh and the back button.

**Mobile (< md): bottom tab bar.** Five slots, 64px tall plus the safe-area inset, labels always visible:

`Browse` · `Borrowing` · **`List`** (centre, a 48px marigold circle with a plus) · `Lending` (with an unread count badge) · `My tools`

A bottom bar beats a hamburger sheet here because the four destinations are used constantly, are all reachable by thumb, and the Lending badge stays visible instead of hiding behind a menu. The top bar on mobile is just the logo lockup (links to Browse) and the `AccountMenu`; the page `h1` is the title, so it is never shown twice.

**Desktop (≥ md): top bar**, 64px, sticky, `bg-background/80 backdrop-blur` with a bottom divider:

Logo (primary lockup, 28px tall) · Browse · My tools · Borrowing · Lending (count badge) · Admin (admins only) · *spacer* · **List a tool** (primary button; on `/tools/new` it shows as current with `aria-current="page"` and an outline style) · `AccountMenu`

Loan detail pages (`/loans/*`) highlight no nav item, because owners and borrowers both reach them.

The active item uses `text-foreground font-medium` plus a 2px ochre underline. Everything else is `text-muted-foreground hover:text-foreground`.

A skip link ("Skip to content") is the first focusable element. Sticky bars never cover the focused element: `scroll-padding-top: 5rem` on `html` when the top bar is sticky.

---

## 15. Screen-by-screen UX spec

Every screen has four states: **loading** (a skeleton shaped like the content, never a blank page or a centred spinner), **empty** (copy from section 3), **error** (`ErrorState` with Try again) and **ready**. Loading never shows empty-state copy.

### 15.1 Public landing (`/`, signed out)

**Job:** in five seconds, explain what this is, show that real tools are here, and get the visitor to sign in.

**Layout (mobile first)**

1. **Header:** primary logo on the left; on ≥ sm, a **Sign in to lend or borrow** button (outline) on the right. On mobile the header holds only the logo, because the hero CTA is directly below.
2. **Hero:** split layout on ≥ lg (copy left, `hero-fallback.svg` or the generated hero right); stacked on mobile with the art below the CTA at 240px tall. Must fit in the first viewport.
   - Headline (display): **Borrow what you need. Lend what you don't.**
   - Subtext (≤ 20 words): "Your neighbours already own the ladder, the drill and the tent. Ask to borrow, then bring it back."
   - CTA: **Sign in to lend or borrow** (primary, lg). Opens Clerk's sign-in modal and returns to `/tools`.
3. **Tool board** ("In the loop right now", h2) with a count: "{n} tools ready to borrow". A grid of `PublicToolCard`s: category tile, tool name, category label. **Name and category only**: no owner, condition, description or location. This is data minimisation, and it's enforced in the Convex query (`tools.listPublic` returns `{ _id, name, category }`), not just hidden in the UI. Show up to 12, then a full-width row: "Sign in to see all {n} tools and their availability." with the same CTA label.
4. **How it works:** three numbered steps in one row on desktop and a vertical list on mobile, separated by hairlines, not three boxed cards: **1 List** "Add a tool you'd lend. Takes a minute." **2 Request** "Pick dates. The owner gets a ping and says yes or no." **3 Return** "We send a friendly reminder if it's late. Mark it returned and the loop closes."
5. **Footer:** simplified wordmark, tagline, "A demo project. No real tools were harmed." (small, muted), theme toggle.

A sticky bottom CTA bar appears on mobile after the hero scrolls out of view (same label).

**States**

- Loading: 8 card skeletons (40px square + two text lines). The hero renders immediately, since it's static.
- Empty: "No tools in the loop yet. Sign in and list the first one." with the CTA.
- Error: "Couldn't load the tool board. The rest of LendLoop works fine; try again in a moment." **Try again**. The hero and CTA stay usable.

### 15.2 Browse all tools (`/tools`)

**Job:** find something to borrow and see at a glance whether it's free.

**Layout**

- `PageHeader`: "Browse tools" with the description "{n} tools from your neighbours". On desktop, a **List a tool** button sits on the right (on mobile it's the centre tab).
- A search input ("Search tools…", `type="search"`, debounced 250ms, synced to `?q=`).
- A `CategoryFilter` chip row that scrolls horizontally on mobile with edge fade masks, each chip showing its icon and label. Beside it on desktop (below on mobile) sits the `AvailabilityToggle` "Available now only", on by default.
- A results line, `aria-live="polite"`: "Showing 9 garden tools available now". This doubles as the filter confirmation, so no toast is needed.
- A grid of `ToolCard`. Card anatomy: the category tile on the left (mobile) or top (desktop), name (`h3`, 2-line clamp), "Garden · Good condition" (muted), a `StatusBadge` ("Available" or "On loan until 14 Dec"), and the owner's first name + `TrustedBadge` if trusted. The owner's own tools show a small "Yours" tag instead of the name.
- Sort: available first, then newest. Over 50 results, paginate with "Load more" (loading row while fetching; "That's every tool." at the end).

**States**

- Loading: the filter chips render immediately (static); the grid shows 6 card skeletons matching card size.
- Empty (no tools at all): `empty-tools.svg` copy with **List a tool**.
- Empty (filters): `no-results.svg`: "No camping tools available", then "Try another category, or include tools that are on loan right now." with **Clear filters**, plus a secondary button **Include On-Loan Tools** when the availability toggle is on.
- Error: `ErrorState` "Couldn't load tools." with **Try again**; filters stay as set.

### 15.3 Tool detail and borrow request (`/tools/[id]`)

**Job:** decide whether this tool fits, then request it for specific dates in under 30 seconds.

**Layout:** a single column on mobile; on ≥ lg, two columns with details on the left (7/12) and a sticky request card on the right (5/12).

- Breadcrumb back link: "← Browse".
- Header: a large category tile (64px), the tool name (h1), and the category + condition as badges. Then the `StatusBadge`.
- **About this tool**: the owner's description (`whitespace-pre-line`, `break-words`).
- **Lender**: avatar initial, first name, `TrustedBadge`, "Lent 7 times". The user's own email and other identifiers are never shown.
- **Upcoming bookings**: "Booked 12–14 Dec, 20–22 Dec". These dates are greyed out in the picker too, so people pick free dates the first time.
- **Request card** (sticky on desktop, a sticky bottom action bar + drawer on mobile):
  - `DateRangeField` (label "When do you need it?"). Disabled days: the past, booked ranges, and anything that would make the loan longer than 14 days. Below it sits the summary: "3 days · Fri 12 – Sun 14 Dec · return by 8pm Sun" (formatted with `Intl`).
  - "Message to {owner} (optional)": a textarea with a 280-character limit and counter, placeholder "e.g. For a weekend shelf project. I can pick it up Friday after 6…". It's optional so we don't ask for more than we need.
  - **Ask to borrow** (primary, full width). It stays **enabled** before a range is picked: pressing it focuses the date field with the inline hint "Pick your dates first." (submit stays enabled until the request starts, per the Vercel guidelines).
  - Small print: "We’ll tell {owner} right away. You’ll see the answer in Borrowing."
- If the viewer owns the tool, the request card is replaced with **Edit tool** and **Delete tool**, plus a link to this tool's incoming requests.
- If the viewer already has a pending request for this tool: "You asked for 12–14 Dec. Waiting for {owner}." with **Cancel request**.

**Feedback:** on submit, the button shows a spinner and "Sending request…" and the form is disabled (no double submit). On success: toast "Request sent. We’ll let {owner} know." and the card switches to the pending state shown above. On failure the dates and message stay filled, with an inline error and **Try again**.

**States:** the loading skeleton mirrors the two-column layout. If the tool was removed: "This tool is no longer listed." with **Browse tools**. If it isn't found or the viewer isn't allowed, render the 404 page with the same tone.

### 15.4 List / edit a tool (`/tools/new`, `/tools/[id]/edit`)

**Job:** list something in under a minute.

**Form** (`max-w-2xl`, labels above fields, helper text below, errors below in `text-destructive`):

| Field | Control | Rules | Copy |
|---|---|---|---|
| Name | `Input`, `name="name"`, `autocomplete="off"` | Required, 3–60 characters | Placeholder "e.g. Bosch cordless drill…" |
| Category | Radio group of 10 stock-photo tiles (2 columns on mobile, 5 from `sm`) | Required | Label "Category" |
| Condition | `Select`: Like new / Good / Well used | Required | Helper "Be honest. It saves awkward returns." |
| Description | `Textarea`, 0–500 characters with counter | Optional | Placeholder "What's included, any quirks, pickup notes…" |

There's no address, phone or photo field. Pickup is arranged in the request message, which keeps personal data out of the database.

- **Live preview** (≥ lg): a `ToolCard` beside the form updates as you type, so the lender sees exactly what neighbours will see.
- Actions: **List a tool** / **Save changes** (primary) and **Cancel** (ghost, goes back). On mobile they sit in a sticky bottom bar.
- Submit focuses the first invalid field. If the save fails, the input is kept.
- Unsaved changes: leaving prompts "Discard changes to {tool}?" with **Keep editing** / **Discard**.
- Edit only: a **Delete this tool** section with **Delete tool**. It opens a `ConfirmDialog`: "Delete {tool}? Pending requests for it will be declined automatically and borrowers notified." Tools currently on loan can't be deleted: "You can delete this after it's returned."
- Success: create → navigate to the new tool's page with toast "Listed. Neighbours can ask to borrow your {tool} now."; edit → toast "Changes saved".

### 15.5 My tools (`/listings`)

**Job:** see every tool I lend and what's happening with each.

- `PageHeader` "My tools" with **List a tool**.
- Summary strip (tabular numbers): "5 listed · 2 on loan · 3 requests waiting", where "requests waiting" links to Lending.
- A list (not a grid; owners scan rather than browse). Each row: category tile, name, condition, `StatusBadge`, and context ("On loan to Sam until 14 Dec", "2 requests waiting", "Available"), plus a row menu (`DropdownMenu` with `aria-label="Actions for {tool}"`) holding **Edit tool**, **View requests** and **Delete tool**.
- Overdue loans are pinned to the top with the overdue badge and "Reminder sent 2 days ago".
- States: loading shows 4 row skeletons. Empty: "You haven’t listed anything yet." with **List a tool**. Error: `ErrorState`.

### 15.6 Borrowing (`/requests`)

**Job:** track everything I've asked to borrow and what I need to give back.

- `PageHeader` "Borrowing".
- Stacked sections on one scrolling page, each with a heading and a count: **With you** (on loan and overdue) · **Booked** (approved, not started) · **Waiting for a reply** · **History** (returned, declined, cancelled; collapsed behind "Show 3 past requests"). An empty section shrinks to one line. Old `?status=past` links open History.
- `RequestRow`: tool name (links to the loan detail), owner first name, date range, `StatusBadge`, a context line and an action.
  - Requested: "Waiting for Priya" · **Cancel request** (ghost; inline confirmation with Undo).
  - Approved, before start: a countdown chip "21 days to go" (then "Starts tomorrow", "Starts today") beside "Collect it from Priya on Fri, 12 Dec".
  - On loan: a countdown chip "11 days left" beside "Bring it back to Priya by Sun, 14 Dec". The chip's icon, wording and colour shift together: normal, due soon (2 days or fewer), due today, overdue.
  - Overdue: chip "2 days overdue" beside "Was due back on Sun, 14 Dec. Please bring it back to Priya when you can." plus "Reminder sent 2 days ago".
  - Declined: "Priya couldn't lend it this time." with **Browse similar** linking to `/tools?category=…`.
- States: loading shows 3 row skeletons. Empty: "Nothing borrowed yet" with **Browse tools**. Error: `ErrorState`.

### 15.7 Lending (`/incoming`)

**Job:** answer neighbours quickly and keep track of what's out.

- `PageHeader` "Lending".
- Stacked sections on one scrolling page, each with a heading and a count: **Needs your reply** · **Out with neighbours** (on loan and overdue, overdue first) · **Booked** (approved, not started) · **History** (collapsed behind "Show 3 past loans"). An empty section shrinks to one line. `#out` links straight to a section, and old `?status=` links still land in the right one.
- Pending card: borrower first name (+ Trusted badge if they are one), tool, date range + "3 days", their optional message quoted, "Requested 3 hours ago", and if the dates clash with another pending request: "Overlaps with Sam's request".
- Actions: **Approve** (primary) and **Decline** (outline). Approve is one tap, applied optimistically: the card animates out of Needs your reply and appears under Booked or Out with neighbours with toast "Approved. We’ve let Sam know." and rolls back with an error toast if the mutation fails. Decline opens a small `ConfirmDialog` with an optional reason ("Sam will see this"), because declining is the action people regret most.
- Approving a request automatically declines other pending requests that overlap those dates. The dialog says so beforehand: "Approving will decline 1 overlapping request."
- Every on-loan and overdue row has **Mark as returned** as its primary button, at every width, with the "Is it back with you?" confirm dialog. Rows also carry the same countdown chip as Borrowing ("11 days left", "3 days overdue").
- States: loading shows 2 card skeletons. Empty: "No one’s asked yet" with **Go to My tools**. Error: `ErrorState`.

### 15.8 Loan detail (`/loans/[id]`)

**Job:** one place for everything about a single loan, including what the automations did.

- Header: tool name (h1), `StatusBadge`, a two-part date block (From Fri, 12 Dec → To Sun, 14 Dec, then "3 days"), and the counterpart line "Borrowing from **Priya**" or "Lending to **Sam**". Each person sees the other's first name only.
- **Due-date card**, straight under the header: the days left are the hero ("11" + "days left", or "Today"), the date beneath ("Due back Sun, 14 Dec"), then the `Progress` bar (`aria-label` "Day 2 of 3"). Bookings show "21" + "days to go" and "Starts Fri, 12 Dec". Overdue reads "2" + "days overdue" in the overdue tone.
- Next step under it, plain and without promising contact features the app doesn't have. Borrower, approved: "Priya has said yes. Collect it from Priya on Fri, 12 Dec and bring it back by Sun, 14 Dec. Use your request note to agree a time." (the last sentence only when they wrote a note).
- Actions by role: the lender's **Mark as returned** is the primary (marigold) button inside the due-date card. The borrower gets "Bring it back to Priya by Sun, 14 Dec. Priya marks it returned once it’s home." Admins see both parties and no actions besides viewing.
- **Activity** (`ActivityTimeline`, newest first, `<ol>` with `<time>`):

| Event | Icon | Sentence (viewer-relative) | Delivery state |
|---|---|---|---|
| Request created | `requested` | "Sam asked to borrow it for 12–14 Dec" | none |
| Owner notified (n8n) | `reminder-sent` | "Priya was notified" | Sent / Retrying / Failed |
| Approved / declined | `on-loan` / `declined` | "Priya approved the request" | none |
| Borrower notified (n8n) | `reminder-sent` | "Sam was notified" | Sent / Retrying / Failed |
| Overdue reminder (daily n8n run) | `overdue` | "Reminder sent to Sam" | Sent / Failed |
| Returned | `returned` | "Priya marked it returned" | none |

  Each row: an icon in a 28px circle on a vertical hairline, the sentence, the relative time ("2 days ago", absolute in a tooltip), and for automation rows a small "Automated" label and a delivery chip. A failed delivery shows "Couldn't deliver. Retrying automatically." in warning colour, so failures are visible, never silent (it mirrors the n8n error workflow writing back to Convex). Reminders are idempotent per loan per day, so the timeline never shows duplicates.
- States: loading shows the header skeleton plus 4 timeline row skeletons. Empty timeline: "No automated activity yet." Not allowed or not found: 404.

### 15.9 Admin console (`/admin`)

**Job:** moderate listings, oversee all loans, and recognise reliable lenders, with every action audited.

- An admin-only route, checked server-side (Convex `requireAdmin`) as well as in middleware. Non-admins get a 404, not a "forbidden" page, so the route doesn't advertise itself.
- `PageHeader` "Admin" with "Signed in as admin" muted. `Tabs` synced to `?tab=`:
  - **Loans:** all loans in a `Table` (desktop) or `RequestRow` cards (mobile). Columns: Tool, Lender, Borrower, Dates, Status, Last automation ("Reminder sent 2d ago"), with a link to the loan detail. Status filter chips: All / Requested / On loan / Overdue / Returned / Declined. `tabular-nums` on the date columns.
  - **Listings:** all tools with Owner, Category, Status and Listed date, plus **Remove listing** per row. `ConfirmDialog`: "Remove {tool} by {owner}? The owner will be notified and pending requests declined." with a required **Reason** select (Unsafe / Not a tool / Spam / Other) that is written to the audit log. Tools on loan show the button disabled with the tooltip "Can be removed after it's returned."
  - **Lenders:** users who have listed at least one tool, showing Name, Tools listed, Completed loans, Overdue count and a **Trusted lender** `Switch`. Toggling confirms inline ("Mark Priya as a trusted lender?") and shows the shield badge across the app.
- A footer note on each tab: "Admin actions are logged with your name and time." (auditability).
- States: table skeleton (8 rows) on load; per-tab empty "Nothing to review"; `ErrorState` per tab, so one failing tab doesn't blank the console.

### 15.10 Global states

- **Route loading** (`loading.tsx`): page-shaped skeletons per route, never a full-screen spinner.
- **404** (`not-found.tsx`): `no-results.svg`, "We couldn't find that page. It may have been removed." with **Browse tools**.
- **Error boundary** (`error.tsx`): `error.svg`, "Something on this page didn't load. Your data is safe." with **Try again** (calls `reset()`) and **Go to Browse**.
- **Auth gate:** signed-out access to an app route redirects to the in-app `/sign-in` page (Clerk `<SignIn />` on a branded split layout, themed by `lib/clerk-appearance.ts`), then back to the original URL. `/sign-up` works the same way.
- **Toasts** carry a 24px icon disc: marigold with an ink check for success, the overdue tone for errors.
- **Toasts:** Sonner, bottom-center on mobile (above the tab bar) and bottom-right on desktop, `aria-live="polite"`. Errors persist until dismissed; successes auto-dismiss after 4 s; undo toasts last 6 s.

---

## 16. Accessibility and quality checklist

- WCAG AA contrast for every text pair (see the table above). Focus ring: 2px `--ring` with a 2px offset, at 3.93:1 or better against the background.
- All interactive elements are reachable and operable by keyboard. Calendar: arrow keys move days, Enter picks a day, Escape closes. Drawers trap focus and restore it on close.
- `<button>` for actions, `<Link>` for navigation, labels on every form control, `aria-label` on icon-only buttons, `aria-hidden` on decorative icons and illustrations.
- One `h1` per page and a hierarchical heading order. A skip link. `scroll-margin-top` on anchored headings.
- Status uses icon + text + colour, never colour alone.
- `color-scheme` set per theme (in `tokens.css`); `<meta name="theme-color">` matches the background in each scheme.
- Inputs: correct `type`, `inputMode`, `autoComplete`; no blocked paste; `font-size` ≥ 16px on mobile.
- `touch-action: manipulation`, `overscroll-behavior: contain` on drawers and sheets.
- Long names: `line-clamp-2` on cards, `truncate` with `min-w-0` in rows, `break-words` in descriptions.
- Dates via `Intl.DateTimeFormat`, rendered client-side or with a stable server locale to avoid hydration mismatch.
- `translate="no"` on the LendLoop name.
- Every mutation button has pressed, in-flight and disabled states, and nothing can be double-submitted.
