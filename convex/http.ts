import { httpRouter } from "convex/server";
import type { z } from "zod";
import { internal } from "./_generated/api";
import { env, httpAction, type ActionCtx } from "./_generated/server";
import { automationEventBody, notificationCheckBody, reminderStatusBody } from "./lib/contracts";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifySignature } from "./lib/hmac";

export const MAX_BODY_BYTES = 16 * 1024;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

const unauthorized = () => json(401, { error: "unauthorized" });
const badRequest = () => json(400, { error: "bad_request" });

async function readVerified(
  request: Request,
): Promise<{ ok: true; body: string } | { ok: false; response: Response }> {
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (declared > MAX_BODY_BYTES) return { ok: false, response: json(413, { error: "too_large" }) };
  if (request.method === "POST") {
    const type = request.headers.get("Content-Type") ?? "";
    if (!type.toLowerCase().startsWith("application/json")) {
      return { ok: false, response: badRequest() };
    }
  }
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) {
    return { ok: false, response: json(413, { error: "too_large" }) };
  }
  const secret = env.N8N_TO_CONVEX_HMAC_SECRET;
  if (!secret) {
    console.error("n8n.auth", { reason: "secret_not_configured" });
    return { ok: false, response: unauthorized() };
  }
  const path = new URL(request.url).pathname;
  const result = await verifySignature({
    secret,
    method: request.method,
    path,
    body,
    timestampHeader: request.headers.get(TIMESTAMP_HEADER),
    signatureHeader: request.headers.get(SIGNATURE_HEADER),
  });
  if (!result.ok) {
    // Log only the reason; never the body or the signature.
    console.warn("n8n.auth", { path, reason: result.reason });
    return { ok: false, response: unauthorized() };
  }
  return { ok: true, body };
}

function parseBody<T extends z.ZodType>(schema: T, body: string): z.infer<T> | null {
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return null;
  }
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

const overdueLoans = httpAction(async (ctx: ActionCtx, request) => {
  const verified = await readVerified(request);
  if (!verified.ok) return verified.response;
  return json(200, await ctx.runMutation(internal.n8nEndpoints.overdueLoans, {}));
});

const reminderStatus = httpAction(async (ctx, request) => {
  const verified = await readVerified(request);
  if (!verified.ok) return verified.response;
  const body = parseBody(reminderStatusBody, verified.body);
  if (!body) return badRequest();
  const outcome = await ctx.runMutation(internal.n8nEndpoints.recordReminder, {
    reminderKey: body.reminderKey,
    loanId: body.loanId,
    status: body.status,
    n8nExecutionId: body.n8nExecutionId,
    error: body.error,
  });
  return outcome.ok ? json(200, { result: outcome.result }) : badRequest();
});

const automationEvents = httpAction(async (ctx, request) => {
  const verified = await readVerified(request);
  if (!verified.ok) return verified.response;
  const body = parseBody(automationEventBody, verified.body);
  if (!body) return badRequest();
  const { v: _version, ...args } = body;
  void _version;
  const outcome = await ctx.runMutation(internal.n8nEndpoints.recordAutomationEvent, args);
  return outcome.ok ? json(200, { result: outcome.result }) : badRequest();
});

const notificationCheck = httpAction(async (ctx, request) => {
  const verified = await readVerified(request);
  if (!verified.ok) return verified.response;
  const body = parseBody(notificationCheckBody, verified.body);
  if (!body) return badRequest();
  const outcome = await ctx.runQuery(internal.n8nEndpoints.notificationCheck, {
    eventId: body.eventId,
    loanId: body.loanId,
  });
  return outcome.ok ? json(200, { send: outcome.send }) : badRequest();
});

const methodNotAllowed = httpAction(async () => json(405, { error: "method_not_allowed" }));

const http = httpRouter();
http.route({ path: "/n8n/overdue-loans", method: "GET", handler: overdueLoans });
http.route({ path: "/n8n/reminder-status", method: "POST", handler: reminderStatus });
http.route({ path: "/n8n/automation-events", method: "POST", handler: automationEvents });
http.route({ path: "/n8n/notification-check", method: "POST", handler: notificationCheck });
for (const path of [
  "/n8n/overdue-loans",
  "/n8n/reminder-status",
  "/n8n/automation-events",
  "/n8n/notification-check",
]) {
  http.route({ path, method: "OPTIONS", handler: methodNotAllowed });
}

export default http;
