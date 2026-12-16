import type { Doc } from "../_generated/dataModel";

const CLERK_IMAGE_ORIGIN = "https://img.clerk.com";
const MAX_IMAGE_URL_LENGTH = 2048;

function decodeBase64Url(segment: string): string | null {
  try {
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    return atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "="));
  } catch {
    return null;
  }
}

/**
 * A Clerk profile photo the person uploaded, or null. Clerk always sends an image URL, even
 * for its generated initials avatar, whose path decodes to `{"type":"default",...}`; uploaded
 * photos decode to `{"type":"proxy",...}`. Only img.clerk.com is accepted, which is also the
 * only image host the CSP allows besides Convex storage.
 */
export function profilePhotoUrl(raw: string | undefined | null): string | null {
  if (!raw || raw.length > MAX_IMAGE_URL_LENGTH) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.origin !== CLERK_IMAGE_ORIGIN || url.username || url.password) return null;
  const decoded = decodeBase64Url(url.pathname.slice(1).split("/")[0] ?? "");
  if (decoded === null) return null;
  try {
    const payload = JSON.parse(decoded) as { type?: unknown };
    if (payload.type === "default") return null;
  } catch {
    return null;
  }
  return url.toString();
}

/** When someone joined, as neighbours see it. The seed may backdate demo neighbours. */
export function memberSince(user: Doc<"users">): number {
  return user.memberSince ?? user._creationTime;
}
