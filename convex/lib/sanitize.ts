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

// Outbound text ends up in a Discord channel: "@" would ping (e.g. a tool named
// "@everyone") and backticks break formatting, so both are neutralised here.
export function sanitizeOutbound(value: string, max: number): string {
  return cleanSingleLine(value).replace(/@/g, "＠").replace(/`/g, "").slice(0, max);
}

export function redact(value: string, max = 300): string {
  return cleanSingleLine(value)
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/[A-Za-z0-9+/_=-]{24,}/g, "[redacted]")
    .slice(0, max);
}
