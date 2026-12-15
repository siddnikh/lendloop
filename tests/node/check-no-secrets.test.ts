import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { checkWorkflowJson } from "../../n8n/scripts/check-no-secrets";

const read = (path: string) => readFileSync(path, "utf8");
const fixtures = join(__dirname, "../../n8n/scripts/fixtures");
const workflows = join(__dirname, "../../n8n/workflows");

describe("n8n export secret check", () => {
  test.each(readdirSync(workflows))("committed workflow %s is clean", (file) => {
    expect(checkWorkflowJson(read(join(workflows, file)), file)).toEqual([]);
  });

  test("clean fixture passes", () => {
    expect(checkWorkflowJson(read(join(fixtures, "clean.json")), "clean.json")).toEqual([]);
  });

  test.each(["bad-discord-webhook.json", "bad-credential-data.json", "bad-pindata.json"])(
    "%s is rejected",
    (file) => {
      expect(checkWorkflowJson(read(join(fixtures, file)), file).length).toBeGreaterThan(0);
    },
  );

  test("hex secrets and a real convexSiteUrl are rejected", () => {
    const clean = read(join(fixtures, "clean.json"));
    const withHex = clean.replace(
      '"nodes": [',
      `"meta": { "note": "${"ab".repeat(20)}" }, "nodes": [`,
    );
    expect(checkWorkflowJson(withHex, "hex.json").length).toBeGreaterThan(0);
    const realUrl = clean.replace("https://YOUR-DEPLOYMENT.convex.site", "https://happy-animal-123.convex.site");
    expect(checkWorkflowJson(realUrl, "url.json").length).toBeGreaterThan(0);
  });
});
