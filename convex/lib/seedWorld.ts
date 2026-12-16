import type { Category, Condition } from "./views";

export const SEED_PEOPLE = ["siddharth", "alex", "jordan", "maya", "arjun", "sam", "lena", "bo"] as const;
export type SeedPerson = (typeof SEED_PEOPLE)[number];

// "Member since" for demo neighbours, as year and month. Siddharth, Alex's and Jordan's
// real dates are kept unless listed here, and Riya always shows her real creation date.
export const SEED_MEMBER_SINCE: Partial<Record<SeedPerson, string>> = {
  maya: "2025-03",
  arjun: "2025-06",
  sam: "2024-11",
  lena: "2024-08",
  bo: "2026-09",
  alex: "2026-01",
  jordan: "2025-02",
};

// Mid-month at noon UTC, so the month reads the same in every time zone.
export function memberSinceMs(yearMonth: string): number {
  const [year, month] = yearMonth.split("-").map(Number);
  return Date.UTC(year, month - 1, 15, 12);
}

export type ToolSeed = {
  key: string;
  owner: SeedPerson;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  createdDaysAgo: number;
  removed?: { daysAgo: number; note: string };
};

// Day offsets are relative to today (UTC); negative is in the past. Pending requests start
// three weeks or more out and current loans run close to the 14-day maximum, because the
// daily rollover expires requests whose start has passed and reviewers arrive days later.
// "DaysAgo" fields are fractional days before now, so timestamps land at believable times.
export type LoanSeed = {
  key: string;
  tool: string;
  borrower: SeedPerson;
  start: number;
  end: number;
  requestedDaysAgo: number;
  note?: string;
} & (
  | { status: "requested" }
  | { status: "approved"; decidedDaysAgo: number }
  | { status: "returned"; decidedDaysAgo: number; returnedDaysAgo: number }
  | { status: "declined"; decidedDaysAgo: number; declineReason: string }
  | { status: "cancelled"; cancelledDaysAgo: number }
);

export type WatchSeed = { key: string; user: SeedPerson; tool: string; createdDaysAgo: number; notifiedDaysAgo?: number };

export type NotificationSeed = { key: string; user: SeedPerson; tool: string; createdDaysAgo: number; readDaysAgo?: number };

export const SEED_TOOLS: ToolSeed[] = [
  // Siddharth
  { key: "sid-drill", owner: "siddharth", name: "Cordless drill", category: "power_tools", condition: "good", createdDaysAgo: 40,
    description: "Bosch 18V combi drill with two batteries and a charger. One battery holds charge noticeably less than the other. Bits not included." },
  { key: "sid-mower", owner: "siddharth", name: "Lawn mower", category: "garden", condition: "fair", createdDaysAgo: 38,
    description: "Electric rotary mower, 34 cm cut, with a 15 m cable. The grass box latch is a bit stiff. Fine for a small back garden." },
  { key: "sid-sewing", owner: "siddharth", name: "Sewing machine", category: "appliances", condition: "like_new", createdDaysAgo: 30,
    description: "Brother basic sewing machine, used a handful of times. Comes with the foot pedal, spare needles and a few bobbins. Good for hems and simple repairs." },
  { key: "sid-lights", owner: "siddharth", name: "Fairy lights (20 m)", category: "events", condition: "good", createdDaysAgo: 25,
    description: "Warm white plug-in fairy lights, 20 m on a reel, indoor and covered outdoor use. One short section near the plug flickers." },
  { key: "sid-ladder", owner: "siddharth", name: "Step ladder", category: "hand_tools", condition: "good", createdDaysAgo: 22,
    description: "Five-step aluminium ladder with a tool tray. Light enough to carry one-handed. Rubber feet are a little worn." },

  // Alex (reviewer account)
  { key: "alex-saw", owner: "alex", name: "Circular saw", category: "power_tools", condition: "good", createdDaysAgo: 20,
    description: "Makita corded circular saw with a fairly new 24-tooth blade and the parallel guide. Please bring your own clamps." },
  { key: "alex-washer", owner: "alex", name: "Pressure washer", category: "cleaning", condition: "good", createdDaysAgo: 19,
    description: "Kärcher K4 with patio cleaner attachment and a 6 m hose. Needs an outside tap and socket." },
  { key: "alex-tent", owner: "alex", name: "Four-person tent", category: "camping", condition: "fair", createdDaysAgo: 18,
    description: "Dome tent that sleeps four snugly. Pitches in about 15 minutes. One pole section is taped but holds fine. Pegs and mallet included." },
  { key: "alex-mixer", owner: "alex", name: "Stand mixer", category: "kitchen", condition: "like_new", createdDaysAgo: 17,
    description: "KitchenAid with the whisk, paddle and dough hook. Bowl is 4.8 litres. Please wash the attachments before returning." },
  { key: "alex-rackets", owner: "alex", name: "Tennis rackets (pair)", category: "sports", condition: "good", createdDaysAgo: 16,
    description: "Two adult rackets with covers and a tube of balls that still bounce. Grips were replaced this year." },

  // Jordan (reviewer admin account)
  { key: "jordan-projector", owner: "jordan", name: "Projector and screen", category: "events", condition: "good", createdDaysAgo: 21,
    description: "1080p projector with HDMI, a 100-inch pull-up screen and a small speaker. Good for garden film nights once it gets dark." },
  { key: "jordan-toolbox", owner: "jordan", name: "Toolbox", category: "hand_tools", condition: "worn", createdDaysAgo: 15,
    description: "Everyday toolbox: claw hammer, screwdrivers, pliers, adjustable spanner, tape measure and a spirit level. Well used, all working." },

  // Neighbours
  { key: "maya-microwave", owner: "maya", name: "Microwave", category: "appliances", condition: "good", createdDaysAgo: 35,
    description: "800W microwave, spare since we got a combi oven. Handy while a kitchen is being redone. Turntable glass has a small chip on the edge." },
  { key: "maya-kayak", owner: "maya", name: "Inflatable kayak", category: "sports", condition: "good", createdDaysAgo: 33,
    description: "Two-person inflatable kayak with paddles, pump and a dry bag. Takes about ten minutes to inflate. Rinse and dry before packing, please." },
  { key: "maya-airfryer", owner: "maya", name: "Air fryer", category: "kitchen", condition: "like_new", createdDaysAgo: 28,
    description: "5.5 litre basket air fryer. Non-stick is in great shape, so wooden or silicone utensils only." },
  { key: "maya-washing", owner: "maya", name: "Portable washing machine", category: "appliances", condition: "fair", createdDaysAgo: 26,
    description: "Twin-tub portable washer, 4.5 kg. Fills from a tap hose. Useful if your machine has broken down. The spin side is loud but works." },
  { key: "arjun-roofbox", owner: "arjun", name: "Roof box", category: "other", condition: "good", createdDaysAgo: 34,
    description: "Thule 420 litre roof box with keys. Fits most roof bars; you need your own bars. Two people needed to lift it on." },
  { key: "arjun-paddleboard", owner: "arjun", name: "Paddleboard", category: "sports", condition: "good", createdDaysAgo: 31,
    description: "Inflatable stand-up paddleboard with paddle, leash, pump and backpack. Suits beginners. A few scuffs on the rails." },
  { key: "arjun-mitre", owner: "arjun", name: "Mitre saw", category: "power_tools", condition: "good", createdDaysAgo: 24,
    description: "Sliding compound mitre saw, 216 mm blade. Great for skirting and decking. Heavy, so best collected by car." },
  { key: "arjun-impact", owner: "arjun", name: "Impact driver", category: "power_tools", condition: "good", createdDaysAgo: 11,
    description: "18V impact driver with one battery, a charger and a small set of hex bits. Drives long screws into decking without pre-drilling. Not a drill: it won't take round drill bits." },
  { key: "arjun-vacuum", owner: "arjun", name: "Wet and dry vacuum", category: "cleaning", condition: "fair", createdDaysAgo: 14,
    description: "20 litre wet and dry vacuum. Picks up water and building dust. The hose has a small repair with tape near the end." },
  { key: "sam-chairs", owner: "sam", name: "Folding chairs (set of 6)", category: "events", condition: "good", createdDaysAgo: 36,
    description: "Six padded folding chairs. Stack flat in a car boot. One has a slightly wobbly leg and is marked with tape." },
  { key: "sam-gazebo", owner: "sam", name: "Gazebo (3 × 3 m)", category: "events", condition: "fair", createdDaysAgo: 32,
    description: "Pop-up gazebo with two side walls and weights for the legs. Takes two people to put up. Small tear in one side wall." },
  { key: "sam-wheelbarrow", owner: "sam", name: "Wheelbarrow", category: "garden", condition: "worn", createdDaysAgo: 29,
    description: "Steel wheelbarrow, 85 litres. The tyre needs a pump every few weeks. Solid otherwise." },
  { key: "lena-hedge", owner: "lena", name: "Hedge trimmer", category: "garden", condition: "good", createdDaysAgo: 37,
    description: "Cordless hedge trimmer, 50 cm blade, one battery that lasts about 40 minutes. Blade guard included." },
  { key: "lena-cooker", owner: "lena", name: "Pressure cooker", category: "kitchen", condition: "good", createdDaysAgo: 27,
    description: "6 litre stovetop pressure cooker. Gasket was replaced recently. Works on gas and induction." },
  { key: "lena-badminton", owner: "lena", name: "Badminton set", category: "sports", condition: "good", createdDaysAgo: 23,
    description: "Four rackets, a net with poles and a tube of shuttlecocks. Sets up on any lawn in five minutes." },
  { key: "lena-screwdrivers", owner: "lena", name: "Screwdriver set", category: "hand_tools", condition: "good", createdDaysAgo: 10,
    description: "Twelve screwdrivers in a roll-up case: flat, Phillips and Pozidriv in several sizes, plus a few precision ones for glasses and toys. The smallest flat one has a slightly rounded tip." },
  { key: "lena-carpet", owner: "lena", name: "Carpet cleaner", category: "cleaning", condition: "good", createdDaysAgo: 12,
    description: "Upright carpet washer with an upholstery tool. Bring your own cleaning solution; I can point you to the one I use." },
  { key: "bo-speaker", owner: "bo", name: "Bluetooth speaker", category: "events", condition: "good", createdDaysAgo: 30,
    description: "Portable party speaker, about 10 hours of battery, splash resistant. Comes with the charging cable." },
  { key: "bo-bike", owner: "bo", name: "Hybrid bicycle", category: "sports", condition: "good", createdDaysAgo: 39,
    description: "Medium frame hybrid bike with lights, a lock and a rear rack. Suits riders about 165 to 180 cm. Recently serviced." },
  { key: "bo-stove", owner: "bo", name: "Camping stove", category: "camping", condition: "good", createdDaysAgo: 26,
    description: "Two-burner camping stove with a windshield. Uses standard butane cartridges, one spare included." },
  { key: "bo-chainsaw", owner: "bo", name: "Petrol chainsaw", category: "power_tools", condition: "fair", createdDaysAgo: 9,
    description: "40 cm bar petrol chainsaw. Chain sharpened last month. Comes with a bar cover and a bottle of chain oil.",
    removed: { daysAgo: 0.1, note: "Petrol chainsaws aren't allowed on LendLoop: they need safety gear and training to use." } },
];

export const SEED_LOANS: LoanSeed[] = [
  // Incoming to Siddharth, one in every state.
  { key: "sid-drill-pending", tool: "sid-drill", borrower: "arjun", start: 20, end: 22, requestedDaysAgo: 3.2, status: "requested",
    note: "Putting up shelves in the spare room. Happy to pick up Saturday morning." },
  { key: "sid-drill-declined", tool: "sid-drill", borrower: "bo", start: -12, end: -10, requestedDaysAgo: 15, status: "declined", decidedDaysAgo: 14.6,
    declineReason: "Sorry Bo, I'm using it myself that weekend. Ask me again any time after." },
  { key: "sid-mower-overdue", tool: "sid-mower", borrower: "sam", start: -10, end: -3, requestedDaysAgo: 12, status: "approved", decidedDaysAgo: 11.5 },
  { key: "sid-sewing-onloan", tool: "sid-sewing", borrower: "maya", start: -2, end: 11, requestedDaysAgo: 5, status: "approved", decidedDaysAgo: 4.7,
    note: "Taking up two pairs of curtains." },
  { key: "sid-lights-returned", tool: "sid-lights", borrower: "arjun", start: -12, end: -8, requestedDaysAgo: 16, status: "returned", decidedDaysAgo: 15.5, returnedDaysAgo: 7 },
  { key: "sid-lights-upcoming", tool: "sid-lights", borrower: "lena", start: 24, end: 26, requestedDaysAgo: 2, status: "approved", decidedDaysAgo: 1.6,
    note: "For my daughter's birthday in the garden." },
  { key: "sid-ladder-returned", tool: "sid-ladder", borrower: "bo", start: -9, end: -7, requestedDaysAgo: 11, status: "returned", decidedDaysAgo: 10.8, returnedDaysAgo: 6 },

  // Siddharth borrowing.
  { key: "sid-out-cooker", tool: "lena-cooker", borrower: "siddharth", start: 28, end: 30, requestedDaysAgo: 0.8, status: "requested" },
  { key: "sid-out-roofbox", tool: "arjun-roofbox", borrower: "siddharth", start: 30, end: 34, requestedDaysAgo: 4, status: "approved", decidedDaysAgo: 3.5,
    note: "Road trip over the long weekend." },
  { key: "sid-out-bike", tool: "bo-bike", borrower: "siddharth", start: -20, end: -18, requestedDaysAgo: 22, status: "returned", decidedDaysAgo: 21.7, returnedDaysAgo: 17 },
  { key: "sid-out-gazebo", tool: "sam-gazebo", borrower: "siddharth", start: 3, end: 4, requestedDaysAgo: 6, status: "cancelled", cancelledDaysAgo: 4 },

  // Incoming to Alex: requests to answer, a loan to mark returned, an overdue one.
  { key: "alex-saw-pending-maya", tool: "alex-saw", borrower: "maya", start: 19, end: 21, requestedDaysAgo: 1, status: "requested",
    note: "Cutting boards for raised garden beds. I'll bring it back clean." },
  { key: "alex-saw-pending-sam", tool: "alex-saw", borrower: "sam", start: 33, end: 34, requestedDaysAgo: 0.2, status: "requested" },
  { key: "alex-mixer-pending", tool: "alex-mixer", borrower: "lena", start: 22, end: 23, requestedDaysAgo: 0.5, status: "requested",
    note: "Baking for the school fair." },
  { key: "alex-mixer-returned", tool: "alex-mixer", borrower: "siddharth", start: -25, end: -23, requestedDaysAgo: 27, status: "returned", decidedDaysAgo: 26.5, returnedDaysAgo: 22 },
  { key: "alex-rackets-stale", tool: "alex-rackets", borrower: "jordan", start: 26, end: 27, requestedDaysAgo: 3.5, status: "requested" },
  { key: "alex-washer-onloan", tool: "alex-washer", borrower: "arjun", start: -2, end: 11, requestedDaysAgo: 4, status: "approved", decidedDaysAgo: 3.8 },
  { key: "alex-tent-overdue", tool: "alex-tent", borrower: "bo", start: -9, end: -3, requestedDaysAgo: 11, status: "approved", decidedDaysAgo: 10.5,
    note: "Festival weekend, back on Sunday." },

  // Alex borrowing.
  { key: "alex-out-kayak", tool: "maya-kayak", borrower: "alex", start: 40, end: 42, requestedDaysAgo: 0.6, status: "requested" },
  { key: "alex-out-ladder", tool: "sid-ladder", borrower: "alex", start: 21, end: 23, requestedDaysAgo: 2.5, status: "approved", decidedDaysAgo: 2,
    note: "Painting the hallway ceiling." },
  { key: "alex-out-hedge", tool: "lena-hedge", borrower: "alex", start: -1, end: 12, requestedDaysAgo: 3, status: "approved", decidedDaysAgo: 2.7 },
  { key: "alex-out-chairs", tool: "sam-chairs", borrower: "alex", start: -9, end: -7, requestedDaysAgo: 12, status: "returned", decidedDaysAgo: 11.6, returnedDaysAgo: 6 },
  { key: "alex-out-paddleboard", tool: "arjun-paddleboard", borrower: "alex", start: -5, end: -4, requestedDaysAgo: 9, status: "declined", decidedDaysAgo: 8.5,
    declineReason: "It's packed for a family trip that week, sorry! Try me next month." },
  { key: "alex-out-stove", tool: "bo-stove", borrower: "alex", start: 9, end: 11, requestedDaysAgo: 5, status: "cancelled", cancelledDaysAgo: 3 },

  // Jordan's projector is out with Sam; Alex is watching it, so Jordan marking it returned
  // fires Alex's "free again" alert.
  { key: "jordan-projector-onloan", tool: "jordan-projector", borrower: "sam", start: -3, end: 10, requestedDaysAgo: 6, status: "approved", decidedDaysAgo: 5.5 },

  // Between neighbours, so Browse and the admin dashboard have more going on.
  { key: "sam-wheelbarrow-overdue", tool: "sam-wheelbarrow", borrower: "lena", start: -6, end: -2, requestedDaysAgo: 8, status: "approved", decidedDaysAgo: 7.6 },
  { key: "arjun-mitre-stale", tool: "arjun-mitre", borrower: "maya", start: 45, end: 46, requestedDaysAgo: 4.2, status: "requested" },
  { key: "maya-airfryer-returned", tool: "maya-airfryer", borrower: "lena", start: -6, end: -3, requestedDaysAgo: 8, status: "returned", decidedDaysAgo: 7.5, returnedDaysAgo: 2 },
  { key: "bo-speaker-returned", tool: "bo-speaker", borrower: "sam", start: -4, end: -2, requestedDaysAgo: 7, status: "returned", decidedDaysAgo: 6.5, returnedDaysAgo: 1 },
  { key: "maya-microwave-onloan", tool: "maya-microwave", borrower: "arjun", start: -4, end: 9, requestedDaysAgo: 6, status: "approved", decidedDaysAgo: 5.8,
    note: "Kitchen is being refitted for two weeks." },
];

export const SEED_WATCHES: WatchSeed[] = [
  { key: "alex-watch-projector", user: "alex", tool: "jordan-projector", createdDaysAgo: 2 },
  { key: "alex-watch-sewing", user: "alex", tool: "sid-sewing", createdDaysAgo: 1.5 },
  { key: "alex-watch-airfryer", user: "alex", tool: "maya-airfryer", createdDaysAgo: 5, notifiedDaysAgo: 2 },
  { key: "alex-watch-speaker", user: "alex", tool: "bo-speaker", createdDaysAgo: 4, notifiedDaysAgo: 1 },
  { key: "jordan-watch-microwave", user: "jordan", tool: "maya-microwave", createdDaysAgo: 1 },
];

// Match what watches.notifyAvailable writes for the watches above that already fired.
export const SEED_NOTIFICATIONS: NotificationSeed[] = [
  { key: "alex-note-speaker", user: "alex", tool: "bo-speaker", createdDaysAgo: 1 },
  { key: "alex-note-airfryer", user: "alex", tool: "maya-airfryer", createdDaysAgo: 2 },
];

// In-app notifications matching what the loan mutations would have written for the seeded
// loans above, for the three accounts people actually sign in to.
export type LoanNotificationSeed = {
  key: string;
  loan: string;
  kind: "loan_requested" | "loan_approved" | "loan_declined" | "loan_returned";
  // Timing comes from the loan row itself, so only whether it has been read is set here.
  read: boolean;
};

export const SEED_LOAN_NOTIFICATIONS: LoanNotificationSeed[] = [
  { key: "sid-note-drill-request", loan: "sid-drill-pending", kind: "loan_requested", read: false },
  { key: "sid-note-lights-request", loan: "sid-lights-upcoming", kind: "loan_requested", read: true },
  { key: "sid-note-roofbox-approved", loan: "sid-out-roofbox", kind: "loan_approved", read: false },
  { key: "sid-note-bike-returned", loan: "sid-out-bike", kind: "loan_returned", read: true },
  { key: "alex-note-saw-maya", loan: "alex-saw-pending-maya", kind: "loan_requested", read: false },
  { key: "alex-note-saw-sam", loan: "alex-saw-pending-sam", kind: "loan_requested", read: false },
  { key: "alex-note-mixer-request", loan: "alex-mixer-pending", kind: "loan_requested", read: false },
  { key: "alex-note-rackets-request", loan: "alex-rackets-stale", kind: "loan_requested", read: true },
  { key: "alex-note-ladder-approved", loan: "alex-out-ladder", kind: "loan_approved", read: true },
  { key: "alex-note-hedge-approved", loan: "alex-out-hedge", kind: "loan_approved", read: true },
  { key: "alex-note-paddleboard-declined", loan: "alex-out-paddleboard", kind: "loan_declined", read: true },
  { key: "alex-note-chairs-returned", loan: "alex-out-chairs", kind: "loan_returned", read: true },
  { key: "jordan-note-projector-request", loan: "jordan-projector-onloan", kind: "loan_requested", read: true },
];

// The brand-new reviewer account. It is kept out of SEED_PEOPLE on purpose: it gets no
// seeded data, and a daily cron wipes whatever reviewers did with it.
export const FRESH_USER_KEY = "fresh-user";
