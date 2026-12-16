import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, signRequest, verifySignature } from "../../convex/lib/hmac";

type Node = {
  name: string;
  type: string;
  onError?: string;
  parameters: Record<string, unknown> & { jsCode?: string; options?: Record<string, unknown> };
};
type Workflow = {
  nodes: Node[];
  connections: Record<string, { main: { node: string }[][] }>;
};

const load = (name: string): Workflow =>
  JSON.parse(readFileSync(join(__dirname, "../../n8n/workflows", `${name}.json`), "utf8"));
const node = (wf: Workflow, name: string) => {
  const found = wf.nodes.find((n) => n.name === name);
  if (!found) throw new Error(`no node ${name}`);
  return found;
};
const next = (wf: Workflow, name: string, output = 0) =>
  (wf.connections[name]?.main[output] ?? []).map((c) => c.node);

// Runs a Code node body the way n8n does for "run once for each item".
function runCode(code: string, item: Record<string, unknown>, refs: Record<string, unknown> = {}) {
  const $ = (name: string) => refs[name];
  const fn = new Function("$input", "$", "$execution", code);
  return fn({ item: { json: item }, all: () => [] }, $, { id: "1" });
}

// Evaluates an n8n "={{ ... }}" parameter. Only the plain JavaScript inside the braces is
// supported, which is all these workflows use.
function evalExpression(value: string, scope: { $: (name: string) => unknown; $json?: unknown }) {
  if (!value.startsWith("=")) return value;
  return value
    .slice(1)
    .replace(/\{\{([\s\S]+?)\}\}/g, (_m, expr: string) =>
      String(new Function("$", "$json", `return (${expr});`)(scope.$, scope.$json)),
    );
}
type Assignment = { name: string; value: string };
const assignments = (n: Node) =>
  (n.parameters.assignments as { assignments: Assignment[] }).assignments;

const notification = load("request-notification");
const overdue = load("overdue-reminders");
const errorHandler = load("error-handler");
const eventId = "3a088b4a-fbce-45f3-8db3-2bc94c7ace8a";

describe("request notification workflow", () => {
  test("asks Convex before posting instead of deduplicating locally", () => {
    expect(notification.nodes.some((n) => n.type === "n8n-nodes-base.removeDuplicates")).toBe(false);
    const path: string[] = [];
    let current = "Respond 202";
    while (current !== "Notify Discord") {
      [current] = next(notification, current);
      if (!current) throw new Error(`no route to Discord after ${path.join(" > ")}`);
      path.push(current);
    }
    expect(path).toEqual(["Build check", "Sign check", "Already sent?", "Not sent yet?", "Compose message", "Notify Discord"]);
    expect(next(notification, "Not sent yet?", 1)).toEqual(["Skip: already sent"]);
  });

  test("the pre-send check signs the route Convex verifies", () => {
    const out = runCode(node(notification, "Build check").parameters.jsCode!, {}, {
      Verify: { first: () => ({ json: { event: { eventId, loanId: "loan1" } } }) },
    });
    expect(JSON.parse(out.json.bodyString)).toEqual({ v: 1, eventId, loanId: "loan1" });
    expect(out.json.canonical).toBe(`v1.${out.json.ts}.POST./n8n/notification-check.${out.json.bodyString}`);
  });

  const composeFor = (type: string) => {
    const event = {
      type,
      recipient: { role: "owner", firstName: "Zoë" },
      tool: { name: "Hedge trimmer" },
      dates: { start: "2026-12-16", end: "2026-12-17" },
      link: "https://lendloop.test/x",
    };
    const $ = (name: string) =>
      name === "Verify" ? { first: () => ({ json: { event } }) } : undefined;
    const [content] = assignments(node(notification, "Compose message"));
    return String(evalExpression(content.value, { $ }));
  };

  test.each(["loan.requested", "loan.approved", "loan.declined", "loan.cancelled", "loan.returned"])(
    "a %s message carries a first name and a link only",
    (type) => {
      const message = composeFor(type);
      expect(message).toContain("Zoë");
      expect(message).toContain("https://lendloop.test/x");
      expect(message).not.toMatch(/Hedge trimmer|2026-12-1[67]/);
    },
  );

  test("a tool.available message names neither the tool nor dates", () => {
    expect(composeFor("tool.available")).toBe(
      "Good news, Zoë: a tool you asked about is free again. Pick your dates on LendLoop: https://lendloop.test/x",
    );
  });

  test("the overdue reminder reads the same as any other loan update", () => {
    const sentence = "there’s news on one of your LendLoop loans. Have a look:";
    expect(String(node(overdue, "Send reminder").parameters.content)).toContain(sentence);
    expect(composeFor("loan.approved")).toContain(sentence);
  });

  test("Verify accepts a tool.available event", () => {
    expect(String(node(notification, "Verify").parameters.jsCode)).toContain("'tool.available'");
  });
});

describe("overdue reminder workflow", () => {
  test("a failed write-back is counted and the loop continues", () => {
    const record = node(overdue, "Record reminder status");
    expect(record.onError).toBe("continueErrorOutput");
    expect(next(overdue, "Record reminder status", 0)).toEqual(["Reminder recorded"]);
    expect(next(overdue, "Record reminder status", 1)).toEqual(["Write-back failed"]);
    expect(next(overdue, "Reminder recorded")).toEqual(["Loop Over Items"]);
    expect(next(overdue, "Write-back failed")).toEqual(["Loop Over Items"]);

    const code = node(overdue, "Count failures").parameters.jsCode!;
    const rows = [
      { status: "sent", recorded: true },
      { status: "failed", recorded: true },
      { status: "sent", recorded: false },
    ];
    const out = new Function("$input", code)({ all: () => rows.map((json) => ({ json })) });
    expect(out).toEqual([{ json: { failed: 1, unrecorded: 1, total: 3 } }]);
  });

  test("the reminder does not reveal the tool, dates or days overdue", () => {
    const content = String(node(overdue, "Send reminder").parameters.content);
    expect(content).not.toMatch(/toolName|endDate|daysOverdue/);
    expect(content).toContain("borrowerFirstName");
  });
});

describe("all workflows", () => {
  test.each([
    ["request-notification", "Notify Discord"],
    ["overdue-reminders", "Send reminder"],
    ["error-handler", "Alert ops"],
  ])("%s posts to Discord with link previews suppressed", (wf, name) => {
    expect(node(load(wf), name).parameters.options).toMatchObject({ flags: ["SUPPRESS_EMBEDS"] });
  });

  const errorText = `Discord delivery failed for event ${eventId}: https://discord.com/api/webhooks/1/x token ${"ab".repeat(20)}`;

  test.each([
    ["request-notification", notification],
    ["overdue-reminders", overdue],
  ])("%s keeps event ids but redacts tokens in error text", (_name, wf) => {
    const out = runCode(node(wf, "Delivery result").parameters.jsCode!, { error: { message: errorText } });
    expect(out.json.status).toBe("failed");
    expect(out.json.error).toContain(eventId);
    expect(out.json.error).toContain("[url]");
    expect(out.json.error).toContain("[redacted]");
  });

  test("the error handler keeps event ids but redacts tokens", () => {
    const out = runCode(node(errorHandler, "Redact").parameters.jsCode!, { rawMessage: errorText });
    expect(out.json.message).toContain(eventId);
    expect(out.json.message).toContain("[redacted]");
    expect(out.json.message).not.toContain("abab");
  });
});

describe("signature canonicalisation matches Convex byte for byte", () => {
  const convexToN8n = "convex-to-n8n-test-secret";
  const n8nToConvex = "n8n-to-convex-test-secret";
  const path = "/webhook/lendloop/request-events";
  const payload = {
    v: 1,
    eventId,
    type: "loan.requested",
    occurredAt: "2026-12-15T10:00:00.000Z",
    loanId: "loan1",
    recipient: { role: "owner", firstName: "Zoë ＠（big） 🔧" },
    link: "https://lendloop.test/loans/loan1",
  };

  // Models the webhook's binary body, "Raw body to text" (extractFromFile decodes as UTF-8
  // by default), "Canonical" and the Crypto node's HMAC (Node's createHmac over a string,
  // which also encodes UTF-8). It does not run n8n itself.
  async function n8nVerifies(body: string, decode: (bytes: Buffer) => string) {
    const signed = await signRequest({ secret: convexToN8n, method: "POST", path, body });
    const headers = {
      "x-lendloop-timestamp": signed[TIMESTAMP_HEADER],
      "x-lendloop-signature": signed[SIGNATURE_HEADER],
    };
    const rawBody = decode(Buffer.from(new TextEncoder().encode(body)));
    const $ = (name: string) =>
      name === "Loan event in" ? { first: () => ({ json: { headers } }) } : undefined;
    const item: Record<string, unknown> = { rawBody };
    for (const a of assignments(node(notification, "Canonical"))) {
      item[a.name] = evalExpression(a.value, { $, $json: item });
    }
    item.expectedSig = createHmac("sha256", convexToN8n).update(String(item.canonical)).digest("hex");
    return runCode(node(notification, "Verify").parameters.jsCode!, item).json;
  }

  test("the raw body is decoded with the default encoding", () => {
    const raw = node(notification, "Raw body to text").parameters;
    expect(raw.operation).toBe("text");
    expect(raw.options).toEqual({});
  });

  test("a non-ASCII payload signed by Convex verifies in n8n", async () => {
    const out = await n8nVerifies(JSON.stringify(payload), (b) => b.toString("utf8"));
    expect(out.valid).toBe(true);
    expect(out.event.recipient.firstName).toBe(payload.recipient.firstName);
  });

  test("an older payload that still carries the tool name and dates verifies too", async () => {
    const older = {
      ...payload,
      tool: { name: "Zoë's drill" },
      dates: { start: "2026-12-16", end: "2026-12-17" },
    };
    const out = await n8nVerifies(JSON.stringify(older), (b) => b.toString("utf8"));
    expect(out.valid).toBe(true);
  });

  test("a payload without a first name or link is rejected", async () => {
    for (const broken of [
      { ...payload, link: "" },
      { ...payload, recipient: { role: "owner" } },
    ]) {
      const out = await n8nVerifies(JSON.stringify(broken), (b) => b.toString("utf8"));
      expect(out.valid).toBe(false);
    }
  });

  test("a tool.available payload signed by Convex verifies in n8n", async () => {
    const available = {
      ...payload,
      type: "tool.available",
      recipient: { role: "watcher", firstName: "Zoë" },
      link: "https://lendloop.test/tools/tool1",
    };
    const out = await n8nVerifies(JSON.stringify(available), (b) => b.toString("utf8"));
    expect(out.valid).toBe(true);
    expect(out.event.type).toBe("tool.available");
  });

  test("decoding the body any other way would fail the check", async () => {
    const out = await n8nVerifies(JSON.stringify(payload), (b) => b.toString("latin1"));
    expect(out.valid).toBe(false);
  });

  test("a non-ASCII write-back signed in n8n verifies in Convex", async () => {
    const built = runCode(node(errorHandler, "Build error event").parameters.jsCode!, {
      executionId: "42",
      workflow: "LendLoop Request Notification",
      message: "Zoë's ＠drill （big） failed: ünïcödé 🔧",
    }).json;
    const sig = createHmac("sha256", n8nToConvex).update(built.canonical).digest("hex");
    const verified = await verifySignature({
      secret: n8nToConvex,
      method: "POST",
      path: "/n8n/automation-events",
      body: built.bodyString,
      timestampHeader: built.ts,
      signatureHeader: `v1=${sig}`,
    });
    expect(verified).toEqual({ ok: true });
  });
});

describe("n8n expressions", () => {
  test("a trailing slash on convexSiteUrl does not change the signed path", () => {
    const http = notification.nodes.find((n) => String(n.parameters.url ?? "").includes("/n8n/notification-check"))!;
    const $ = () => ({ first: () => ({ json: { convexSiteUrl: "https://x.convex.site//" } }) });
    expect(evalExpression(String(http.parameters.url), { $ })).toBe("https://x.convex.site/n8n/notification-check");
  });

  test("errors without an execution get distinct ids and keep the trigger message", () => {
    const summary = assignments(node(errorHandler, "Summary"));
    const field = (name: string) => summary.find((a) => a.name === name)!.value;
    const trigger = { workflow: { name: "LendLoop Overdue Reminders" }, trigger: { error: { message: "boom" } } };
    const $ = () => ({ first: () => ({ json: trigger }) });
    const first = evalExpression(field("executionId"), { $ });
    expect(first).toMatch(/^trigger-\d+$/);
    expect(evalExpression(field("rawMessage"), { $ })).toBe("boom");
    const withExecution = () => ({ first: () => ({ json: { execution: { id: "7" } } }) });
    expect(evalExpression(field("executionId"), { $: withExecution })).toBe("7");
  });
});
