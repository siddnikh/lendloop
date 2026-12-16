// Seeds the demo world for reviewers. Run from the repo root, after the seed functions are
// deployed to the target Convex deployment:
//
//   TESTER_PASSWORD='…' bun scripts/seed-demo.ts           # the deployment in .env.local
//   TESTER_PASSWORD='…' bun scripts/seed-demo.ts --prod    # the project's production deployment
//
// Safe to re-run: Clerk users are looked up before they are created, and the Convex seed skips
// everything it has inserted before. It never changes Convex env vars and never prints secrets.
//
// It also copies each seeded person's uploaded Clerk photo (never Clerk's generated avatar)
// into their users row, backdates "Member since" for demo neighbours, and adds a `picture`
// claim to the Clerk JWT template named "convex" if it is missing, so photos stay in sync at
// every sign-in. That is the only Clerk setting it changes; existing claims are kept.
//
// It also creates Riya (tester_new), a brand-new account with no data, so reviewers see the
// welcome, the first steps checklist and the tour. A daily Convex cron (seed:resetFresh) wipes
// whatever reviewers did with her account at 03:00 UTC.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SEED_MEMBER_SINCE, memberSinceMs } from "../convex/lib/seedWorld";

const CLERK_API = "https://api.clerk.com/v1";
const SIDDHARTH_EMAIL = "mailtosiddnikh@gmail.com";
const JORDAN_EMAIL = "jordan+clerk_test@example.com";
const STOCK_DIR = join(process.cwd(), "public", "images", "stock");

type Person = "siddharth" | "alex" | "jordan" | "maya" | "arjun" | "sam" | "lena" | "bo";

const NEIGHBOURS: { person: Person; username: string }[] = [
  { person: "maya", username: "maya_demo" },
  { person: "arjun", username: "arjun_demo" },
  { person: "sam", username: "sam_demo" },
  { person: "lena", username: "lender_test" },
  { person: "bo", username: "borrower_test" },
];

// The +clerk_test addresses let Clerk's test verification code 424242 work on a dev instance.
type Tester = { username: string; email: string; firstName: string };

const TESTERS: (Tester & { person: Person })[] = [
  { person: "alex", username: "tester_user", email: "alex+clerk_test@example.com", firstName: "Alex" },
  { person: "jordan", username: "tester_admin", email: JORDAN_EMAIL, firstName: "Jordan" },
];

// Not a seed person: she gets no listings or loans, only a users row marked as fresh.
const FRESH_TESTER: Tester = { username: "tester_new", email: "riya+clerk_test@example.com", firstName: "Riya" };

// Seed listing key (convex/lib/seedWorld.ts) to a file in public/images/stock. A missing file
// is skipped with a warning, so slugs can be added later and the script re-run.
const SLUG_FOR_ITEM: Record<string, string> = {
  "sid-drill": "cordless-drill",
  "sid-mower": "lawn-mower",
  "sid-sewing": "sewing-machine",
  "sid-lights": "fairy-lights",
  "sid-ladder": "step-ladder",
  "alex-saw": "circular-saw",
  "alex-washer": "pressure-washer",
  "alex-tent": "tent",
  "alex-mixer": "stand-mixer",
  "alex-rackets": "tennis-rackets",
  "jordan-projector": "projector",
  "jordan-toolbox": "toolbox",
  "maya-microwave": "microwave",
  "maya-kayak": "kayak",
  "maya-airfryer": "air-fryer",
  "maya-washing": "washing-machine",
  "arjun-roofbox": "roof-box",
  "arjun-paddleboard": "paddleboard",
  "arjun-mitre": "circular-saw",
  "arjun-impact": "impact-driver",
  "arjun-vacuum": "vacuum",
  "sam-chairs": "folding-chairs",
  "sam-gazebo": "gazebo",
  "sam-wheelbarrow": "wheelbarrow",
  "lena-hedge": "hedge-trimmer",
  "lena-cooker": "kitchen",
  "lena-badminton": "badminton-set",
  "lena-screwdrivers": "hand-tools",
  "lena-carpet": "carpet-cleaner",
  "bo-speaker": "bluetooth-speaker",
  "bo-bike": "bicycle",
  "bo-stove": "camping-stove",
  "bo-chainsaw": "garden",
};

const convexFlags = process.argv.includes("--prod") ? ["--prod"] : [];

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

function readEnvLocal(name: string): string | undefined {
  if (process.env[name]) return process.env[name];
  const path = join(process.cwd(), ".env.local");
  if (!existsSync(path)) return undefined;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && match[1] === name) return match[2].replace(/^['"]|['"]$/g, "");
  }
  return undefined;
}

const clerkKey = readEnvLocal("CLERK_SECRET_KEY") ?? fail("CLERK_SECRET_KEY not found in the environment or .env.local.");
const testerPassword = process.env.TESTER_PASSWORD;

type ClerkUser = {
  id: string;
  username: string | null;
  first_name: string | null;
  has_image: boolean;
  image_url: string | null;
  email_addresses: { email_address: string; verification: { status: string } | null }[];
};

async function clerk<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${CLERK_API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${clerkKey}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    // Clerk's error body names the problem (e.g. form_password_pwned) without echoing input.
    const detail = await res
      .json()
      .then((j: { errors?: { code?: string; long_message?: string }[] }) =>
        (j.errors ?? []).map((e) => `${e.code}: ${e.long_message}`).join("; "),
      )
      .catch(() => "");
    fail(`Clerk ${method} ${path.split("?")[0]} failed with ${res.status}. ${detail}`);
  }
  return (await res.json()) as T;
}

async function findClerkUser(query: Record<string, string>): Promise<ClerkUser | null> {
  const users = await clerk<ClerkUser[]>("GET", `/users?${new URLSearchParams({ ...query, limit: "2" })}`);
  return users[0] ?? null;
}

function warnIfUnverified(user: ClerkUser, email: string) {
  const entry = user.email_addresses.find((e) => e.email_address.toLowerCase() === email.toLowerCase());
  if (entry?.verification?.status !== "verified") {
    console.warn(`  ! ${email} is not verified in Clerk, so it can't be granted admin.`);
  }
}

async function ensureTester(t: Tester): Promise<ClerkUser> {
  const existing =
    (await findClerkUser({ username: t.username })) ?? (await findClerkUser({ email_address: t.email }));
  if (existing) {
    const patch: Record<string, string> = {};
    if (existing.first_name !== t.firstName) patch.first_name = t.firstName;
    if (testerPassword) patch.password = testerPassword;
    const user = Object.keys(patch).length
      ? await clerk<ClerkUser>("PATCH", `/users/${existing.id}`, patch)
      : existing;
    console.log(`  ${t.username}: exists${testerPassword ? ", password set from TESTER_PASSWORD" : ""}`);
    warnIfUnverified(user, t.email);
    return user;
  }
  if (!testerPassword) fail(`Set TESTER_PASSWORD to create ${t.username}.`);
  const user = await clerk<ClerkUser>("POST", "/users", {
    username: t.username,
    email_address: [t.email],
    password: testerPassword,
    first_name: t.firstName,
  });
  console.log(`  ${t.username}: created`);
  warnIfUnverified(user, t.email);
  return user;
}

// `convex run` prints the return value as JSON, possibly after log lines.
function parseRunOutput(out: string): unknown {
  const text = out.trim();
  try {
    return JSON.parse(text);
  } catch {
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (!/^[[{"]/.test(lines[i].trim())) continue;
      try {
        return JSON.parse(lines.slice(i).join("\n"));
      } catch {
        // keep looking
      }
    }
    return text;
  }
}

function convexRun<T>(fn: string, args: Record<string, unknown> = {}): T {
  try {
    const out = execFileSync("bunx", ["convex", "run", ...convexFlags, fn, JSON.stringify(args)], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return parseRunOutput(out) as T;
  } catch (err) {
    const stderr = (err as { stderr?: string }).stderr ?? "";
    fail(`convex run ${fn} failed.\n${stderr.trim()}`);
  }
}

function convexEnvHas(name: string, value: string): boolean | null {
  try {
    const out = execFileSync("bunx", ["convex", "env", "get", ...convexFlags, name], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return out.split(",").some((e) => e.trim().toLowerCase() === value);
  } catch {
    return null;
  }
}

async function upsertConvexUser(label: string, user: ClerkUser, fallbackName: string, fresh = false) {
  const res = convexRun<{ id: string; created: boolean; firstName: string }>("seed:upsertUser", {
    clerkUserId: user.id,
    firstName: user.first_name ?? fallbackName,
    ...(fresh && { fresh: true }),
  });
  console.log(`  ${label}: ${res.created ? "users row created" : "users row exists"}, shown as "${res.firstName}"`);
  return res.id;
}

type JwtTemplate = {
  id: string;
  name: string;
  claims: Record<string, unknown>;
  lifetime: number | null;
  allowed_clock_skew: number | null;
  custom_signing_key: boolean;
};

const PICTURE_CLAIM = "{{user.image_url}}";

// Adds `picture` to the "convex" template so Convex sees it as identity.pictureUrl. Every
// other claim and setting is sent back as read. Only claim names are printed.
async function ensurePictureClaim() {
  const templates = await clerk<JwtTemplate[]>("GET", "/jwt_templates");
  const template = templates.find((t) => t.name === "convex") ?? fail('Clerk JWT template "convex" was not found.');
  console.log(`  claims: ${Object.keys(template.claims).join(", ")}`);
  if (template.claims.picture === PICTURE_CLAIM) {
    console.log("  picture claim already there");
    return;
  }
  if (template.claims.picture !== undefined) {
    console.warn("  ! picture claim exists with a different value; left as it is");
    return;
  }
  if (template.custom_signing_key) {
    console.warn("  ! the template uses a custom signing key, so add the picture claim in the Clerk dashboard:");
    console.warn(`    "picture": "${PICTURE_CLAIM}"`);
    return;
  }
  await clerk<JwtTemplate>("PATCH", `/jwt_templates/${template.id}`, {
    name: template.name,
    claims: { ...template.claims, picture: PICTURE_CLAIM },
    ...(template.lifetime !== null && { lifetime: template.lifetime }),
    ...(template.allowed_clock_skew !== null && { allowed_clock_skew: template.allowed_clock_skew }),
  });
  console.log("  picture claim added; photos update at each person's next sign-in");
}

async function setProfile(label: string, userId: string, user: ClerkUser, person?: Person) {
  const since = person ? SEED_MEMBER_SINCE[person] : undefined;
  // has_image is false for Clerk's generated initials avatar, which the app never shows.
  const imageUrl = user.has_image && user.image_url ? user.image_url : undefined;
  if (!imageUrl && !since) {
    console.log(`  ${label}: no uploaded photo, real member-since date`);
    return;
  }
  const res = convexRun<{ imageUrl: boolean; memberSince: boolean }>("seed:setProfile", {
    userId,
    ...(imageUrl && { imageUrl }),
    ...(since && { memberSince: memberSinceMs(since) }),
  });
  const parts = [
    imageUrl ? (res.imageUrl ? "photo set" : "photo unchanged") : "no uploaded photo",
    since ? `member since ${since}${res.memberSince ? "" : " (unchanged)"}` : "real member-since date",
  ];
  console.log(`  ${label}: ${parts.join(", ")}`);
}

async function main() {
  console.log(`Target: ${convexFlags.length ? "production deployment" : "deployment in .env.local"}\n`);

  console.log("Clerk users");
  const sid =
    (await findClerkUser({ email_address: SIDDHARTH_EMAIL })) ?? fail("Siddharth's Clerk user was not found.");
  console.log("  siddharth: found");
  const neighbours: { person: Person; user: ClerkUser }[] = [];
  for (const n of NEIGHBOURS) {
    const user = (await findClerkUser({ username: n.username })) ?? fail(`Clerk user ${n.username} was not found.`);
    console.log(`  ${n.username}: found`);
    neighbours.push({ person: n.person, user });
  }
  const testers: { person: Person; user: ClerkUser; firstName: string }[] = [];
  for (const t of TESTERS) testers.push({ person: t.person, user: await ensureTester(t), firstName: t.firstName });
  const riya = await ensureTester(FRESH_TESTER);

  // Siddharth goes first: his row already exists from a real sign-in, so the seed checks the
  // issuer against it before creating any new row.
  console.log("\nConvex users");
  const people = {} as Record<Person, string>;
  people.siddharth = await upsertConvexUser("siddharth", sid, "Siddharth");
  for (const n of neighbours) people[n.person] = await upsertConvexUser(n.person, n.user, "Neighbour");
  for (const t of testers) people[t.person] = await upsertConvexUser(t.person, t.user, t.firstName);
  const riyaId = await upsertConvexUser("riya (fresh)", riya, FRESH_TESTER.firstName, true);


  console.log("\nSeeding listings, loans, watches, notifications and delivery history");
  const summary = convexRun<{
    created: { tools: number; loans: number; watches: number; notifications: number; automationEvents: number };
    existing: number;
    skipped: string[];
  }>("seed:run", { people });
  const c = summary.created;
  console.log(
    `  created ${c.tools} listings, ${c.loans} loans, ${c.watches} watches, ${c.notifications} notifications, ${c.automationEvents} automation events; ${summary.existing} already there`,
  );
  for (const s of summary.skipped) console.warn(`  ! skipped ${s}`);

  console.log("\nPhotos");
  const needPhotos = convexRun<{ seedKey: string; toolId: string }[]>("seed:toolsWithoutPhotos");
  let uploaded = 0;
  const missing: string[] = [];
  for (const { seedKey, toolId } of needPhotos) {
    const slug = SLUG_FOR_ITEM[seedKey];
    const file = slug ? join(STOCK_DIR, `${slug}.jpg`) : null;
    if (!file || !existsSync(file)) {
      missing.push(`${seedKey} (${slug ?? "no slug"}.jpg)`);
      continue;
    }
    const uploadUrl = convexRun<string>("tools:generatePhotoUploadUrlInternal");
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": "image/jpeg" },
      body: readFileSync(file),
    });
    if (!res.ok) fail(`Uploading ${slug}.jpg failed with ${res.status}.`);
    const { storageId } = (await res.json()) as { storageId: string };
    convexRun("tools:attachPhotoInternal", { toolId, storageId });
    uploaded++;
  }
  console.log(`  attached ${uploaded} photos`);
  for (const m of missing) console.warn(`  ! no stock photo for ${m}; add it and re-run`);

  // Last, so a Clerk hiccup here can't stop listings, loans or photos from being seeded.
  console.log("\nProfiles");
  await setProfile("siddharth", people.siddharth, sid);
  for (const n of neighbours) await setProfile(n.person, people[n.person], n.user, n.person);
  for (const t of testers) await setProfile(t.person, people[t.person], t.user, t.person);
  await setProfile("riya (fresh)", riyaId, riya);

  console.log("\nClerk JWT template");
  await ensurePictureClaim();

  console.log("\nAdmin");
  const jordanIsAdmin = convexEnvHas("ADMIN_EMAILS", JORDAN_EMAIL);
  if (jordanIsAdmin) {
    console.log(`  ${JORDAN_EMAIL} is already in ADMIN_EMAILS.`);
  } else {
    console.log("  This script does not change Convex env. To make tester_admin an admin, run:");
    const flag = convexFlags.join(" ");
    console.log(
      `\n    bunx convex env set ${flag ? `${flag} ` : ""}ADMIN_EMAILS "$(bunx convex env get ${flag ? `${flag} ` : ""}ADMIN_EMAILS),${JORDAN_EMAIL}"\n`,
    );
    console.log("  Jordan becomes admin at his next sign-in.");
  }
  console.log("\nFresh reviewer");
  console.log("  Riya (tester_new) is reset every day at 03:00 UTC. To reset her now, or to replay");
  console.log("  onboarding for any account, run:");
  const flag = convexFlags.length ? `${convexFlags.join(" ")} ` : "";
  console.log(`\n    bunx convex run ${flag}seed:resetFresh '{}'`);
  console.log(`    bunx convex run ${flag}seed:resetOnboarding '{"userId":"${riyaId}"}'\n`);
  console.log("\nDone.");
}

await main();
