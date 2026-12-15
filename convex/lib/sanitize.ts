import { appError } from "./errors";

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function cleanText(value: string): string {
  return value.replace(CONTROL_CHARS, "").trim();
}

export function cleanSingleLine(value: string): string {
  return cleanText(value).replace(/\s+/g, " ");
}

export function requireLength(
  value: string,
  field: string,
  min: number,
  max: number,
): string {
  if (value.length < min || value.length > max) {
    throw appError(
      "INVALID_INPUT",
      min > 0
        ? `${field} must be between ${min} and ${max} characters.`
        : `${field} must be at most ${max} characters.`,
    );
  }
  return value;
}

// Outbound text is posted by a trusted bot account, so anything Discord would render as a
// mention, link, masked link or formatting is swapped for an inert lookalike. "@" pings,
// "<" starts channel and role mentions, "://" makes a clickable link, brackets build
// masked links, and the rest is markdown.
const OUTBOUND_LOOKALIKES: Record<string, string> = {
  "@": "＠",
  "<": "‹",
  ">": "›",
  "[": "［",
  "]": "］",
  "(": "（",
  ")": "）",
  "*": "＊",
  _: "＿",
  "~": "～",
  "|": "｜",
  "#": "＃",
  "\\": "＼",
};

export function sanitizeOutbound(value: string, max: number): string {
  return cleanSingleLine(value)
    .replace(/`/g, "")
    .replace(/:\/\//g, ":／／")
    .replace(/[@<>[\]()*_~|#\\]/g, (c) => OUTBOUND_LOOKALIKES[c])
    .slice(0, max);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Event ids are UUIDs and are needed to debug, so they survive; any other long token-like
// run (webhook tokens, secrets, signatures) is removed.
export function redact(value: string, max = 300): string {
  return cleanSingleLine(value)
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/[A-Za-z0-9+/_=-]{24,}/g, (m) => (UUID.test(m) ? m : "[redacted]"))
    .slice(0, max);
}
