export type TourStep = {
  id: string;
  route: string;
  /** Value of a `data-tour` attribute. No target shows the card in the middle of the screen. */
  target?: string;
  title: string;
  body: string;
  adminOnly?: boolean;
  /** Left out of the tour when its target isn't on the page when the tour starts. */
  optional?: boolean;
};

export const TOUR_START_ROUTE = "/tools";

export const TOUR_STEPS: TourStep[] = [
  {
    id: "intro",
    route: "/tools",
    title: "Welcome to LendLoop",
    body: "A one-minute look at how borrowing and lending work here. Skip whenever you like, and take the tour again from your account menu.",
  },
  {
    id: "first-steps",
    route: "/tools",
    target: "first-steps",
    optional: true,
    title: "Your first steps",
    body: "A few things to try. They tick themselves off as you go, and you can hide them any time.",
  },
  {
    id: "browse",
    route: "/tools",
    target: "browse-filters",
    title: "Find what you need",
    body: "Search by name, or pick a category to narrow things down.",
  },
  {
    id: "quick-view",
    route: "/tools",
    target: "browse-tool",
    optional: true,
    title: "Have a closer look",
    body: "Tap a tool to see its photo, condition and free dates. Ask to borrow from there, or tap Borrow on the card.",
  },
  {
    id: "notify",
    route: "/tools",
    target: "browse-out-tool",
    optional: true,
    title: "Out right now? Notify me",
    body: "Tools on loan stay listed. Tap Notify me and we’ll tell you as soon as it’s free.",
  },
  {
    id: "list",
    route: "/tools",
    target: "nav-new",
    title: "Lend something",
    body: "List a tool with a photo and a line about it. You choose who borrows it, and when.",
  },
  {
    id: "bell",
    route: "/tools",
    target: "bell",
    title: "Your notifications",
    body: "Requests, answers and reminders land here, so nobody has to chase anyone.",
  },
  {
    id: "lending",
    route: "/incoming",
    target: "nav-incoming",
    title: "Lending",
    body: "Requests for your tools wait here. Approve or decline (no reason needed), and mark a tool returned when it’s back.",
  },
  {
    id: "borrowing",
    route: "/requests",
    target: "nav-requests",
    title: "Borrowing",
    body: "Everything you’ve asked for: waiting for an answer, booked, out with you, and returned.",
  },
  {
    id: "admin-attention",
    route: "/admin",
    target: "admin-attention",
    adminOnly: true,
    title: "Needs your attention",
    body: "Overdue loans and requests nobody has answered come first, so you know where to look.",
  },
  {
    id: "admin-health",
    route: "/admin",
    target: "admin-health",
    adminOnly: true,
    title: "Health",
    body: "Whether notifications are reaching n8n and Discord, and anything that needs a retry.",
  },
  {
    id: "admin-stats",
    route: "/admin",
    target: "admin-stats",
    adminOnly: true,
    title: "Stats",
    body: "How the neighbourhood is doing at a glance: listings, loans and lenders.",
  },
];

/** Steps for this person, given which optional targets are on the page right now. */
export function stepsFor(opts: { isAdmin: boolean; hasTarget: (target: string) => boolean }): TourStep[] {
  return TOUR_STEPS.filter(
    (s) => (!s.adminOnly || opts.isAdmin) && (!s.optional || !s.target || opts.hasTarget(s.target)),
  );
}

export type Rect = { top: number; left: number; width: number; height: number };
export type Size = { width: number; height: number };

const GAP = 12;
const MARGIN = 16;
export const SPOTLIGHT_PADDING = 6;

export function spotlightRect(target: Rect): Rect {
  return {
    top: target.top - SPOTLIGHT_PADDING,
    left: target.left - SPOTLIGHT_PADDING,
    width: target.width + SPOTLIGHT_PADDING * 2,
    height: target.height + SPOTLIGHT_PADDING * 2,
  };
}

/**
 * Where the step card goes: below the target if it fits, else above, else docked at the
 * bottom. With no target it is centred, or docked above the tab bar on a phone. `bottomInset`
 * is the height of anything fixed to the bottom of the screen (the phone tab bar).
 */
export function placeCard(
  target: Rect | null,
  card: Size,
  viewport: Size,
  bottomInset = 0,
): { top: number; left: number } {
  const floor = viewport.height - bottomInset - MARGIN;
  const clampLeft = (left: number) => Math.max(MARGIN, Math.min(left, viewport.width - card.width - MARGIN));
  const docked = Math.max(MARGIN, floor - card.height);
  if (!target) {
    const phone = viewport.width < 640;
    return {
      top: phone ? docked : Math.max(MARGIN, (viewport.height - card.height) / 2),
      left: clampLeft((viewport.width - card.width) / 2),
    };
  }
  const spot = spotlightRect(target);
  const left = clampLeft(spot.left + spot.width / 2 - card.width / 2);
  const below = spot.top + spot.height + GAP;
  if (below + card.height <= floor) return { top: below, left };
  const above = spot.top - GAP - card.height;
  if (above >= MARGIN) return { top: above, left };
  return { top: docked, left };
}
