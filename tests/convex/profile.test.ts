import { afterEach, describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { profilePhotoUrl } from "../../convex/lib/profile";
import { NOW, createTool, expectAppError, setupTest, signIn, teardownTest, type T } from "./setup";

afterEach(teardownTest);

const ISSUER = "https://test.clerk.accounts.dev";
const clerkImage = (payload: object) =>
  `https://img.clerk.com/${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
const PHOTO = clerkImage({ type: "proxy", src: "https://images.clerk.dev/uploaded/img_abc" });
const DEFAULT_AVATAR = clerkImage({ type: "default", iid: "ins_1", rid: "user_1", initials: "MA" });

function identity(name: string, pictureUrl?: string) {
  return {
    tokenIdentifier: `${ISSUER}|${name}`,
    subject: name,
    issuer: ISSUER,
    givenName: name,
    email: `${name.toLowerCase()}@example.com`,
    emailVerified: true,
    ...(pictureUrl !== undefined && { pictureUrl }),
  };
}

async function signInWithPhoto(t: T, name: string, pictureUrl?: string) {
  const client = t.withIdentity(identity(name, pictureUrl));
  const me = await client.mutation(api.users.ensureCurrent, {});
  return { client, id: me.id as Id<"users">, me };
}

const storedImage = (t: T, id: Id<"users">) => t.run(async (ctx) => (await ctx.db.get(id))?.imageUrl ?? null);

describe("profilePhotoUrl", () => {
  test("keeps an uploaded Clerk photo", () => {
    expect(profilePhotoUrl(PHOTO)).toBe(PHOTO);
  });

  test("drops Clerk's generated avatar, other hosts and junk", () => {
    expect(profilePhotoUrl(DEFAULT_AVATAR)).toBeNull();
    expect(profilePhotoUrl(PHOTO.replace("img.clerk.com", "img.clerk.com.evil.test"))).toBeNull();
    expect(profilePhotoUrl(PHOTO.replace("https:", "http:"))).toBeNull();
    expect(profilePhotoUrl("https://example.com/me.jpg")).toBeNull();
    expect(profilePhotoUrl("https://img.clerk.com/not-base64-json")).toBeNull();
    expect(profilePhotoUrl(`${PHOTO}${"a".repeat(3000)}`)).toBeNull();
    expect(profilePhotoUrl("")).toBeNull();
    expect(profilePhotoUrl(undefined)).toBeNull();
  });
});

describe("profile photo from the Clerk token", () => {
  test("an uploaded photo is stored at first sign-in and returned to its owner", async () => {
    const { t } = setupTest();
    const maya = await signInWithPhoto(t, "Maya", PHOTO);
    expect(maya.me.imageUrl).toBe(PHOTO);
    expect(await storedImage(t, maya.id)).toBe(PHOTO);
  });

  test("Clerk's generated avatar is never stored", async () => {
    const { t } = setupTest();
    const maya = await signInWithPhoto(t, "Maya", DEFAULT_AVATAR);
    expect(maya.me.imageUrl).toBeNull();
    expect(await storedImage(t, maya.id)).toBeNull();
  });

  test("a changed photo replaces the old one, and going back to the default clears it", async () => {
    const { t } = setupTest();
    const first = await signInWithPhoto(t, "Maya", PHOTO);
    const newer = clerkImage({ type: "proxy", src: "https://images.clerk.dev/uploaded/img_new" });
    await signInWithPhoto(t, "Maya", newer);
    expect(await storedImage(t, first.id)).toBe(newer);
    await signInWithPhoto(t, "Maya", DEFAULT_AVATAR);
    expect(await storedImage(t, first.id)).toBeNull();
  });

  test("a token without the picture claim keeps the stored photo", async () => {
    const { t } = setupTest();
    const first = await signInWithPhoto(t, "Maya", PHOTO);
    const again = await signInWithPhoto(t, "Maya");
    expect(again.me.imageUrl).toBe(PHOTO);
    expect(await storedImage(t, first.id)).toBe(PHOTO);
  });
});

describe("who sees the photo and member-since date", () => {
  test("the signed-out list carries only tool names and categories, never a person", async () => {
    const { t } = setupTest();
    const maya = await signInWithPhoto(t, "Maya", PHOTO);
    await createTool(maya.client);
    const rows = await t.query(api.tools.listPublic, {});
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(["category", "name"]);
    expect(JSON.stringify(rows)).not.toContain("img.clerk.com");
  });

  test("signed-in neighbours see the lender's photo and member-since date next to their first name", async () => {
    const { t } = setupTest();
    const maya = await signInWithPhoto(t, "Maya", PHOTO);
    const toolId = await createTool(maya.client);
    const sam = await signIn(t, "Sam");
    const [card] = await sam.client.query(api.tools.list, {});
    expect(card.owner).toEqual({ firstName: "Maya", trustedLender: false, imageUrl: PHOTO, memberSince: NOW.getTime() });
    const detail = await sam.client.query(api.tools.get, { toolId });
    expect(detail.owner.imageUrl).toBe(PHOTO);
  });

  test("a stored URL that isn't an uploaded Clerk photo is never sent", async () => {
    const { t } = setupTest();
    const maya = await signInWithPhoto(t, "Maya");
    await t.run((ctx) => ctx.db.patch(maya.id, { imageUrl: DEFAULT_AVATAR }));
    await createTool(maya.client);
    const sam = await signIn(t, "Sam");
    const [card] = await sam.client.query(api.tools.list, {});
    expect(card.owner.imageUrl).toBeNull();
  });

  test("the loan counterpart and the bell carry the other person's photo", async () => {
    const { t } = setupTest();
    const maya = await signInWithPhoto(t, "Maya", PHOTO);
    const toolId = await createTool(maya.client);
    const sam = await signIn(t, "Sam");
    const loanId = await sam.client.mutation(api.loans.request, {
      toolId,
      startDate: "2026-12-20",
      endDate: "2026-12-22",
    });
    const asBorrower = await sam.client.query(api.loans.get, { loanId });
    expect(asBorrower.counterpart.imageUrl).toBe(PHOTO);
    const asLender = await maya.client.query(api.loans.get, { loanId });
    expect(asLender.counterpart).toMatchObject({ firstName: "Sam", imageUrl: null });

    const mayaBell = await maya.client.query(api.notifications.listMine, {});
    const request = mayaBell.find((n) => n.kind === "loan_requested");
    expect(request?.person).toEqual({ firstName: "Sam", imageUrl: null });
    const welcome = mayaBell.find((n) => n.kind === "welcome");
    expect(welcome?.person).toBeNull();
  });
});

describe("member since", () => {
  test("defaults to when the account was created", async () => {
    const { t } = setupTest();
    const maya = await signIn(t, "Maya");
    await createTool(maya.client);
    const sam = await signIn(t, "Sam");
    const [card] = await sam.client.query(api.tools.list, {});
    const created = await t.run(async (ctx) => (await ctx.db.get(maya.id))!._creationTime);
    expect(card.owner.memberSince).toBe(created);
  });

  test("the seed override wins and re-running it changes nothing", async () => {
    const { t } = setupTest();
    const maya = await signIn(t, "Maya");
    await createTool(maya.client);
    const since = Date.UTC(2025, 2, 15, 12);
    const first = await t.mutation(internal.seed.setProfile, { userId: maya.id, imageUrl: PHOTO, memberSince: since });
    expect(first).toEqual({ imageUrl: true, memberSince: true });
    const audits = async () =>
      (await t.run((ctx) => ctx.db.query("auditLog").collect())).filter((r) => r.action === "seed.profile").length;
    expect(await audits()).toBe(1);

    const again = await t.mutation(internal.seed.setProfile, { userId: maya.id, imageUrl: PHOTO, memberSince: since });
    expect(again).toEqual({ imageUrl: false, memberSince: false });
    expect(await audits()).toBe(1);

    const sam = await signIn(t, "Sam");
    const [card] = await sam.client.query(api.tools.list, {});
    expect(card.owner).toMatchObject({ imageUrl: PHOTO, memberSince: since });
  });

  test("the seed refuses Clerk's generated avatar", async () => {
    const { t } = setupTest();
    const maya = await signIn(t, "Maya");
    await expectAppError(
      t.mutation(internal.seed.setProfile, { userId: maya.id, imageUrl: DEFAULT_AVATAR }),
      "INVALID_INPUT",
    );
  });
});
