import { afterEach, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { MAX_PHOTO_BYTES, UPLOAD_URLS_PER_HOUR } from "../../convex/lib/photos";
import { TODAY, createTool, expectAppError, setupTest, signIn, teardownTest, type T } from "./setup";

afterEach(teardownTest);

async function upload(t: T, type = "image/png", bytes = 64) {
  return t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(bytes)], { type })));
}

async function fileExists(t: T, id: Id<"_storage">) {
  return (await t.run((ctx) => ctx.db.system.get("_storage", id))) !== null;
}

const toolInput = {
  name: "Cordless drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "ok",
};

test("an upload URL needs a signed-in user and is capped per hour", async () => {
  const { t } = setupTest();
  await expectAppError(t.mutation(api.tools.generatePhotoUploadUrl, {}), "UNAUTHENTICATED");
  const alice = await signIn(t, "Alice");
  for (let i = 0; i < UPLOAD_URLS_PER_HOUR; i++) {
    expect(await alice.client.mutation(api.tools.generatePhotoUploadUrl, {})).toMatch(/^https:/);
  }
  await expectAppError(alice.client.mutation(api.tools.generatePhotoUploadUrl, {}), "LIMIT");
  const bob = await signIn(t, "Bob");
  await bob.client.mutation(api.tools.generatePhotoUploadUrl, {});
});

test("a tool created with a photo returns its URL in every tool view", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const photo = await upload(t);
  const toolId = await alice.client.mutation(api.tools.create, { ...toolInput, photoStorageId: photo });
  const url = await t.run((ctx) => ctx.storage.getUrl(photo));
  expect(url).toBeTruthy();

  expect(Object.keys((await t.query(api.tools.listPublic, {}))[0]).sort()).toEqual(["category", "name"]);
  expect((await bob.client.query(api.tools.list, {}))[0].photoUrl).toBe(url);
  expect((await bob.client.query(api.tools.get, { toolId })).photoUrl).toBe(url);
  expect((await alice.client.query(api.tools.listMine, {}))[0].photoUrl).toBe(url);

  const loanId = await bob.client.mutation(api.loans.request, { toolId, startDate: TODAY, endDate: TODAY });
  expect((await bob.client.query(api.loans.get, { loanId })).tool.photoUrl).toBe(url);
  expect((await alice.client.query(api.loans.listIncoming, {}))[0].tool.photoUrl).toBe(url);
  const admin = await signIn(t, "Ada", { email: "admin@example.com" });
  const all = await admin.client.query(api.admin.listAllLoans, {
    paginationOpts: { numItems: 10, cursor: null },
  });
  expect(all.page[0].tool.photoUrl).toBe(url);
});

test("a tool without a photo has photoUrl null", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const toolId = await createTool(alice.client);
  expect((await alice.client.query(api.tools.get, { toolId })).photoUrl).toBeNull();
});

test("only small images in an allowed format are accepted", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  for (const photo of [
    await upload(t, "image/svg+xml"),
    await upload(t, "application/pdf"),
    await upload(t, "image/png", MAX_PHOTO_BYTES + 1),
  ]) {
    await expectAppError(
      alice.client.mutation(api.tools.create, { ...toolInput, photoStorageId: photo }),
      "INVALID_INPUT",
    );
  }
  const ok = await upload(t, "image/png", MAX_PHOTO_BYTES);
  await alice.client.mutation(api.tools.create, { ...toolInput, photoStorageId: ok });
});

test("a file that no longer exists is refused", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const photo = await upload(t);
  await t.run((ctx) => ctx.storage.delete(photo));
  await expectAppError(
    alice.client.mutation(api.tools.create, { ...toolInput, photoStorageId: photo }),
    "INVALID_INPUT",
  );
});

test("another listing's photo can't be reused, so it can't be deleted through it", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const photo = await upload(t);
  await alice.client.mutation(api.tools.create, { ...toolInput, photoStorageId: photo });
  await expectAppError(
    bob.client.mutation(api.tools.create, { ...toolInput, photoStorageId: photo }),
    "CONFLICT",
  );
  const bobTool = await createTool(bob.client);
  await expectAppError(
    bob.client.mutation(api.tools.update, { toolId: bobTool, photoStorageId: photo }),
    "CONFLICT",
  );
  expect(await fileExists(t, photo)).toBe(true);
});

test("replacing a photo deletes the old file, null clears it, and re-sending is a no-op", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const first = await upload(t);
  const toolId = await alice.client.mutation(api.tools.create, { ...toolInput, photoStorageId: first });

  await alice.client.mutation(api.tools.update, { toolId, photoStorageId: first });
  expect(await fileExists(t, first)).toBe(true);

  const second = await upload(t, "image/jpeg");
  await alice.client.mutation(api.tools.update, { toolId, photoStorageId: second });
  expect(await fileExists(t, first)).toBe(false);
  expect((await t.run((ctx) => ctx.db.get(toolId)))?.photoStorageId).toBe(second);

  await alice.client.mutation(api.tools.update, { toolId, name: "Impact driver" });
  expect((await t.run((ctx) => ctx.db.get(toolId)))?.photoStorageId).toBe(second);

  await alice.client.mutation(api.tools.update, { toolId, photoStorageId: null });
  expect(await fileExists(t, second)).toBe(false);
  const doc = await t.run((ctx) => ctx.db.get(toolId));
  expect(doc?.photoStorageId).toBeUndefined();
  expect((await alice.client.query(api.tools.get, { toolId })).photoUrl).toBeNull();
});

test("only the owner can change a tool's photo", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const bob = await signIn(t, "Bob");
  const photo = await upload(t);
  const toolId = await alice.client.mutation(api.tools.create, { ...toolInput, photoStorageId: photo });
  await expectAppError(bob.client.mutation(api.tools.update, { toolId, photoStorageId: null }), "FORBIDDEN");
  expect(await fileExists(t, photo)).toBe(true);
});

test("the seed mutation attaches and replaces a photo by tool id", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  const toolId = await createTool(alice.client);
  const first = await upload(t);
  await t.mutation(internal.tools.attachPhotoInternal, { toolId, storageId: first });
  expect((await t.run((ctx) => ctx.db.get(toolId)))?.photoStorageId).toBe(first);
  const second = await upload(t);
  await t.mutation(internal.tools.attachPhotoInternal, { toolId, storageId: second });
  expect(await fileExists(t, first)).toBe(false);
  expect(await t.mutation(internal.tools.generatePhotoUploadUrlInternal, {})).toMatch(/^https:/);
  await expectAppError(
    t.mutation(internal.tools.attachPhotoInternal, { toolId, storageId: await upload(t, "text/html") }),
    "INVALID_INPUT",
  );
});

test("retention prunes upload grants older than a day", async () => {
  const { t } = setupTest();
  const alice = await signIn(t, "Alice");
  await alice.client.mutation(api.tools.generatePhotoUploadUrl, {});
  await t.mutation(internal.maintenance.retention, {});
  expect(await t.run((ctx) => ctx.db.query("photoUploadGrants").collect())).toHaveLength(1);
  vi.setSystemTime(new Date("2026-12-17T10:00:00.000Z"));
  await t.mutation(internal.maintenance.retention, {});
  expect(await t.run((ctx) => ctx.db.query("photoUploadGrants").collect())).toHaveLength(0);
});
