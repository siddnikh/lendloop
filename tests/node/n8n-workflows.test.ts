import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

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

  test("the channel message carries a first name and a link only", () => {
    const value = JSON.stringify(node(notification, "Compose message").parameters);
    expect(value).not.toMatch(/tool\.name|dates\.|start|end\b/);
    expect(value).toContain("recipient.firstName");
    expect(value).toContain("e.link");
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
