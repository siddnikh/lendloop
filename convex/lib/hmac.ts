export const SIGNATURE_HEADER = "X-LendLoop-Signature";
export const TIMESTAMP_HEADER = "X-LendLoop-Timestamp";
export const MAX_SKEW_SECONDS = 300;

export type VerifyFailure = "missing_header" | "malformed" | "stale" | "bad_signature";

// Fields are joined with "." and no length prefixes. That is unambiguous only because the
// timestamp is digits, the method is a fixed verb and every signed path is a fixed route
// without dots; a path taken from input or a field that can contain "." would need prefixes.
export function canonicalString(
  timestamp: string,
  method: string,
  path: string,
  body: string,
): string {
  return `v1.${timestamp}.${method.toUpperCase()}.${path}.${body}`;
}

async function importKey(secret: string, usage: "sign" | "verify") {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const out = new Uint8Array(new ArrayBuffer(32));
  for (let i = 0; i < 32; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await importKey(secret, "sign");
  return toHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}

export async function signRequest(opts: {
  secret: string;
  method: string;
  path: string;
  body: string;
  nowMs?: number;
}): Promise<Record<string, string>> {
  const timestamp = String(Math.floor((opts.nowMs ?? Date.now()) / 1000));
  const sig = await hmacHex(
    opts.secret,
    canonicalString(timestamp, opts.method, opts.path, opts.body),
  );
  return { [TIMESTAMP_HEADER]: timestamp, [SIGNATURE_HEADER]: `v1=${sig}` };
}

export async function verifySignature(opts: {
  secret: string;
  method: string;
  path: string;
  body: string;
  timestampHeader: string | null;
  signatureHeader: string | null;
  nowMs?: number;
}): Promise<{ ok: true } | { ok: false; reason: VerifyFailure }> {
  const { timestampHeader, signatureHeader } = opts;
  if (!timestampHeader || !signatureHeader) return { ok: false, reason: "missing_header" };
  if (!/^\d{1,12}$/.test(timestampHeader) || !signatureHeader.startsWith("v1=")) {
    return { ok: false, reason: "malformed" };
  }
  const nowSeconds = Math.floor((opts.nowMs ?? Date.now()) / 1000);
  if (Math.abs(nowSeconds - Number(timestampHeader)) > MAX_SKEW_SECONDS) {
    return { ok: false, reason: "stale" };
  }
  const provided = fromHex(signatureHeader.slice(3));
  if (!provided) return { ok: false, reason: "malformed" };
  const key = await importKey(opts.secret, "verify");
  // subtle.verify compares in constant time, unlike comparing hex strings.
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    provided,
    new TextEncoder().encode(
      canonicalString(timestampHeader, opts.method, opts.path, opts.body),
    ),
  );
  return valid ? { ok: true } : { ok: false, reason: "bad_signature" };
}
