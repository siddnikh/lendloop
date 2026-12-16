# UI principles and the decisions behind them

I built LendLoop as a take-home project for Fluence International. Once the first version was working, I tested it hands-on, playing each role (lender, borrower and admin), and wrote down every moment where the interface left me confused or stuck. Each note is below, with what I learned and what changed. The learnings became standing rules: any new screen or component in this repo has to follow them.

## The rules

1. **Every screen ends in a next step.** Empty pages say why they are empty and what you can do about it, with a tip.
2. **Anything blocked explains itself.** A greyed-out date or button says why on hover and tap, and who could change it.
3. **Explain how it works where the decision happens.** Listing and borrowing each come with a short "how it works".
4. **The main action is never one click away from where you are.** You can request a tool from the card, from a quick-view window, and from the tool's page.
5. **Unavailable is not invisible.** Tools out on loan stay on the page, say when they are back, and offer "Notify me".
6. **Real photos beat clever icons.** Tools show the lender's photo; choices use real stock photos.
7. **Choices are concrete and the interface reacts.** Conditions are described by how the tool feels to use, and typing a tool's name updates the category and the preview.
8. **Previews look like previews.** "What neighbours will see" sits in its own frame, clearly apart from the form.
9. **Status changes feel like something happened.** Colour, an icon and words together; upcoming steps carry a little anticipation.
10. **Dashboards are organised around attention.** "Needs you now" first, then health, then reference.
11. **Modals are designed, not dumped.** Only what matters for the decision, in clear sections, with the action easy to reach.
12. **Exits land somewhere sensible.** Signing out takes you to sign-in, never a broken page.

These sit on top of the existing feedback rules: every action responds instantly, failures say how to fix them, successes are confirmed, and loading never looks like emptiness.

## What I noticed, and what changed

| # | What I noticed while testing | Rule | What changed |
|---|---|---|---|
| 1 | The admin dashboard didn't make it clear where to look | Rule 10 | Admin now opens with a "needs attention" area, then system health, then the full tables, each clearly separated |
| 2 | Empty pages showed a picture but nothing to do | Rule 1 | Empty states now give next steps and tips, such as how to get more requests |
| 3 | Browse didn't explain what happens when you list or borrow | Rule 3 | A short "how LendLoop works" on browse |
| 4 | The only way to borrow was to open a tool's page | Rules 4 and 11 | Request from the card, from a quick-view window, or from the page |
| 5 | Tools out on loan weren't shown with anything to do | Rule 5 | Out-on-loan tools stay visible, say when they're back, and offer "Notify me" on the card, in the quick view and on the page. When the tool frees up you get an in-app notification (the bell) and a Discord alert |
| 6 | Greyed-out dates in the calendar gave no reason | Rule 2 | Blocked dates explain themselves on hover, focus or tap: booked by a neighbour (and that only the owner or that borrower can free it, by cancelling before it starts), still out with someone, your own request, or in the past. A legend sits under the calendar |
| 7 | Tools had no real pictures | Rule 6 | Owners upload a photo of their tool; demo tools use real stock photos |
| 8 | The category picker used icons that were hard to read at a glance | Rule 6 | Categories are picked from real photos |
| 9 | "Good" or "Fair" condition didn't mean much | Rule 7 | Each condition says what the tool feels like to use |
| 10 | The preview looked like part of the form | Rule 8 | The preview has its own frame, background and label |
| 11 | Typing a tool name didn't change anything | Rule 7 | Typing "drill" suggests the category and updates the preview picture |
| 12 | Sending a request felt flat | Rule 9 | A clear, coloured confirmation with an icon |
| 13 | The loan timeline's future steps looked dead | Rule 9 | Upcoming steps glow softly and say what happens next |
| 14 | Signing out left a broken page | Rule 12 | Sign-out goes to the sign-in page |
| 15 | The landing page could be more distinctive | — | A new landing page in the "sticker" direction from the open-source Hallmark design skill, rebuilt with LendLoop's own yellow theme and fonts |
| 16 | The bell only ever told me a tool was free again; requests, answers and returns happened silently (my note 11) | Rules 9 and 1 | Every loan event now lands in the bell, each with its own icon: a new request for the lender, the answer for the borrower (a decline reason only ever goes to the borrower), a cancellation for the other person, a "starts tomorrow", "due back tomorrow" or overdue reminder, and "Loop closed" when a tool comes back. Each one opens the loan |
| 17 | A brand-new account landed on Browse with no idea where to start (my note 14) | Rules 1 and 3 | A welcome in the bell and a "First steps" checklist on Browse: add your name if it's missing, list something, ask to borrow something, turn on Notify me, take the tour. It ticks itself off from what you actually do, can be hidden to a small pill, and says "You’re all set" when it's done |
| 18 | Nothing showed me around the app the first time (my notes 12 and 13) | Rule 3 | A short guided tour that highlights the real screens one at a time, with Next, Back and Skip, a step count, keyboard support and a version that works with the phone tab bar. It starts once for new accounts and can be replayed from the account menu. Admins get three more steps on their dashboard |
| 19 | Reviewers could only see the app as people who'd already been using it (my note 12) | — | A third demo account, Riya, with nothing in it, wiped back to brand new every night, so anyone can see the first-run experience |
| 20 | Browse buried the tools under a wide explainer, and the cards were small | Rules 4 and 10 | Search, categories, your requests, first steps and "How LendLoop works" sit in a sidebar on a wide screen; the tools get the rest of the page with bigger cards. On a phone the tools come first, and the explainer and checklist sit behind small buttons |
| 21 | Search only matched exact text, so "driller" found nothing | Rule 12 | Search understands word forms and related things ("driller" also finds impact drivers and screwdriver sets, marked "Related"), shows how many it found as you type, can be cleared in one tap, and opens with "/" on a keyboard |

## Two choices worth calling out

- **Privacy over detail in shared spaces.** Other neighbours see "Out right now" rather than "overdue", and the Discord alert for a watched tool doesn't name the tool. The channel is shared, so it shouldn't reveal who is late or who wants what.
- **Photos everywhere, with an honest fallback.** When an owner hasn't uploaded a photo, the app shows a stock photo matched to the tool's name. The listing form's preview says it's a stock photo until they add their own.
