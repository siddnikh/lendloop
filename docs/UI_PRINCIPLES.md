# UI principles and the decisions behind them

I built LendLoop as a take-home project for Fluence International. Once the first version was working, I tested it hands-on, playing each role (lender, borrower and admin), and wrote down every moment where the interface left me confused or stuck. Each note is below, with what I learned and what changed. The learnings became standing rules: any new screen or component in this repo has to follow them.

## The rules

1. **Every screen ends in a next step.** Empty pages say why they are empty and what you can do about it, with a tip.
2. **Anything blocked explains itself.** A greyed-out date or button says why on hover and tap, and who could change it.
3. **Explain how it works where the decision happens.** Listing and borrowing each come with a short "how it works".
4. **The main action is never one click away from where you are.** You can request a tool from the card, from a quick-view window, and from the tool's page.
5. **Unavailable is not invisible.** Tools out on loan stay on the page, say when they are back, and offer "Notify me".
6. **Real photos beat clever icons.** Listings show the owner's photo; choices use real stock photos.
7. **Choices are concrete and the interface reacts.** Conditions are described by how the tool feels to use, and typing a tool's name updates the category and the preview.
8. **Previews look like previews.** "What neighbours will see" sits in its own frame, clearly apart from the form.
9. **Status changes feel like something happened.** Colour, an icon and words together; upcoming steps carry a little anticipation.
10. **Dashboards are organised around attention.** "Needs you now" first, then health, then reference.
11. **Modals are designed, not dumped.** Only what matters for the decision, in clear sections, with the action easy to reach.
12. **Exits land somewhere sensible.** Signing out takes you to sign-in, never a broken page.

These sit on top of the existing feedback rules: every action responds instantly, failures say how to fix them, successes are confirmed, and loading never looks like emptiness.

## What we heard, and what we are changing

| # | What the tester noticed | The lesson | What we are changing |
|---|---|---|---|
| 1 | The admin dashboard didn't make it clear where to look | Rule 10 | Admin now opens with a "needs attention" area, then system health, then the full tables, each clearly separated |
| 2 | Empty pages showed a picture but nothing to do | Rule 1 | Empty states now give next steps and tips, such as how to get more requests |
| 3 | Browse didn't explain what happens when you list or borrow | Rule 3 | A short "how LendLoop works" on browse |
| 4 | The only way to borrow was to open a tool's page | Rules 4 and 11 | Request from the card, from a quick-view window, or from the page |
| 5 | Tools out on loan weren't shown with anything to do | Rule 5 | Unavailable tools stay visible with "Notify me", in the list and on the page; you get an in-app notification and a Discord alert when it frees up |
| 6 | Greyed-out dates in the calendar gave no reason | Rule 2 | Hovering or tapping a blocked date says why and whether the owner can change it |
| 7 | Tools had no real pictures | Rule 6 | Owners upload a photo of their tool; demo tools use real stock photos |
| 8 | The category picker used icons that were hard to read at a glance | Rule 6 | Categories are picked from real photos |
| 9 | "Good" or "Fair" condition didn't mean much | Rule 7 | Each condition says what the tool feels like to use |
| 10 | The preview looked like part of the form | Rule 8 | The preview has its own frame, background and label |
| 11 | Typing a tool name didn't change anything | Rule 7 | Typing "drill" suggests the category and updates the preview picture |
| 12 | Sending a request felt flat | Rule 9 | A clear, coloured confirmation with an icon |
| 13 | The loan timeline's future steps looked dead | Rule 9 | Upcoming steps glow softly and say what happens next |
| 14 | Signing out left a broken page | Rule 12 | Sign-out goes to the sign-in page |
| 15 | The landing page could be more distinctive | — | A new landing page, built with the open-source Hallmark design skill and kept within LendLoop's yellow theme |
