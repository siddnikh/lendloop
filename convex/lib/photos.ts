import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { appError } from "./errors";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const UPLOAD_URLS_PER_HOUR = 20;
const HOUR_MS = 3_600_000;

// SVG is left out on purpose: the file is served from the deployment's origin with the
// content type the uploader declared, and an SVG can carry script.
export const PHOTO_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export async function grantUploadUrl(ctx: MutationCtx, userId: Id<"users">): Promise<string> {
  const now = Date.now();
  const recent = await ctx.db
    .query("photoUploadGrants")
    .withIndex("by_user", (q) => q.eq("userId", userId).gt("createdAt", now - HOUR_MS))
    .take(UPLOAD_URLS_PER_HOUR);
  if (recent.length >= UPLOAD_URLS_PER_HOUR) {
    throw appError("LIMIT", "You’ve uploaded a lot of photos in the last hour. Try again in a little while.");
  }
  await ctx.db.insert("photoUploadGrants", { userId, createdAt: now });
  return await ctx.storage.generateUploadUrl();
}

// _storage does not record who uploaded a file, so the checks are on the file itself and on
// it not already belonging to another listing. The latter matters most: replacing a photo
// deletes the old file, so a shared id would let one owner delete another's photo.
export async function requirePhoto(
  ctx: MutationCtx,
  storageId: Id<"_storage">,
  forToolId?: Id<"tools">,
): Promise<Id<"_storage">> {
  const meta = await ctx.db.system.get("_storage", storageId);
  if (!meta) throw appError("INVALID_INPUT", "That photo didn’t finish uploading. Try again.");
  if (!meta.contentType || !PHOTO_CONTENT_TYPES.has(meta.contentType.toLowerCase())) {
    throw appError("INVALID_INPUT", "That photo needs to be a JPEG, PNG, WebP, GIF or AVIF image.");
  }
  if (meta.size > MAX_PHOTO_BYTES) {
    throw appError("INVALID_INPUT", "That photo is over 5 MB. Choose a smaller one.");
  }
  const users = await ctx.db
    .query("tools")
    .withIndex("by_photo", (q) => q.eq("photoStorageId", storageId))
    .take(2);
  if (users.some((t) => t._id !== forToolId)) {
    throw appError("CONFLICT", "That photo is already used by another tool. Upload it again.");
  }
  return storageId;
}

// Patches the tool and deletes the file it replaced. `null` clears the photo.
export async function setToolPhoto(
  ctx: MutationCtx,
  tool: Doc<"tools">,
  storageId: Id<"_storage"> | null,
): Promise<void> {
  const previous = tool.photoStorageId;
  if (previous === (storageId ?? undefined)) return;
  if (storageId) await requirePhoto(ctx, storageId, tool._id);
  await ctx.db.patch(tool._id, { photoStorageId: storageId ?? undefined, updatedAt: Date.now() });
  if (previous) await ctx.storage.delete(previous);
}
