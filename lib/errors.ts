import { ConvexError } from "convex/values";
import type { AppErrorCode, AppErrorData } from "@/convex/lib/errors";

export type { AppErrorCode };

export type ErrorInfo = { code: AppErrorCode | "UNKNOWN"; message: string };

function isAppErrorData(data: unknown): data is AppErrorData {
  return (
    typeof data === "object" &&
    data !== null &&
    typeof (data as AppErrorData).code === "string" &&
    typeof (data as AppErrorData).message === "string"
  );
}

export function errorInfo(error: unknown, fallback: string): ErrorInfo {
  if (error instanceof ConvexError && isAppErrorData(error.data)) {
    return { code: error.data.code, message: error.data.message };
  }
  return { code: "UNKNOWN", message: fallback };
}

export function isNotFound(error: unknown) {
  const { code } = errorInfo(error, "");
  return code === "NOT_FOUND" || code === "FORBIDDEN";
}

export function isInvalidId(error: unknown) {
  return error instanceof Error && /ArgumentValidationError|does not match validator/i.test(error.message);
}
