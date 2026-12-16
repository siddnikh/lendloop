import type { Id } from "@/lib/convex-api";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
const MAX_EDGE = 1600;
// Below this, a photo that is already small enough in pixels is sent untouched.
const REENCODE_ABOVE_BYTES = 1.5 * 1024 * 1024;

export type PreparedPhoto = { ok: true; blob: Blob } | { ok: false; message: string };

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

// Phones produce 4000px, 8 MB photos. Shrinking to 1600px keeps them sharp on any card and
// brings them well under the 5 MB limit. HEIC from iPhones is converted when the browser can
// decode it (Safari can), which is also why the type check comes after decoding.
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (file.type && !file.type.startsWith("image/")) {
    return { ok: false, message: "That file isn’t a photo. Choose a JPEG, PNG, WebP, GIF or AVIF image." };
  }
  const accepted = PHOTO_TYPES.includes(file.type);
  // GIFs may be animated, and drawing one to a canvas keeps only the first frame.
  if (file.type === "image/gif") return sizeChecked(file);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return {
      ok: false,
      message: accepted
        ? "We couldn’t open that photo. It may be damaged. Try another one."
        : "We couldn’t open that photo. Try a JPEG or PNG instead (iPhone photos can be shared as “Most Compatible”).",
    };
  }

  const longest = Math.max(bitmap.width, bitmap.height);
  if (accepted && longest <= MAX_EDGE && file.size <= REENCODE_ABOVE_BYTES) {
    bitmap.close();
    return sizeChecked(file);
  }

  const scale = Math.min(1, MAX_EDGE / longest);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    return accepted ? sizeChecked(file) : { ok: false, message: "We couldn’t open that photo. Try a JPEG or PNG instead." };
  }
  const keepsTransparency = file.type === "image/png" || file.type === "image/webp";
  if (!keepsTransparency) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await canvasToBlob(canvas, keepsTransparency ? "image/webp" : "image/jpeg", 0.85);
  // Browsers that can't encode the requested type fall back to PNG, which is still accepted.
  if (!blob || !PHOTO_TYPES.includes(blob.type)) {
    return accepted ? sizeChecked(file) : { ok: false, message: "We couldn’t convert that photo. Try a JPEG or PNG instead." };
  }
  return sizeChecked(scale < 1 || !accepted || blob.size < file.size ? blob : file);
}

function sizeChecked(blob: Blob): PreparedPhoto {
  if (blob.size > MAX_PHOTO_BYTES) {
    return { ok: false, message: "That photo is over 5 MB. Choose a smaller one, or take a screenshot of it." };
  }
  return { ok: true, blob };
}

export class UploadError extends Error {}

// XHR rather than fetch so the form can show real upload progress.
export function uploadPhoto(
  url: string,
  blob: Blob,
  onProgress: (fraction: number) => void,
): Promise<Id<"_storage">> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", blob.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const { storageId } = JSON.parse(xhr.responseText) as { storageId?: string };
          if (storageId) return resolve(storageId as Id<"_storage">);
        } catch {}
      }
      console.warn("Photo upload failed", xhr.status, xhr.responseText.slice(0, 200));
      reject(new UploadError("Couldn’t upload your photo. Try again in a moment."));
    };
    xhr.onerror = () => reject(new UploadError("Couldn’t upload your photo. Check your connection and try again."));
    xhr.send(blob);
  });
}
