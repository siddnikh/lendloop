import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CONVEX_URL_PLACEHOLDER = "https://YOUR-DEPLOYMENT.convex.site";
const ID_KEYS = new Set(["id", "versionId", "webhookId"]);
const SENSITIVE_KEY = /secret|token|password|apikey|hmac/i;
const DISCORD_WEBHOOK = /(discord|discordapp)\.com\/api\/webhooks/i;
const HEX_RUN = /[0-9a-fA-F]{32,}/;
const BASE64_RUN = /[A-Za-z0-9+/]{40,}={0,2}/;

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function isObject(value: Json): value is { [key: string]: Json } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEmpty(value: Json): boolean {
  if (Array.isArray(value)) return value.length === 0;
  if (isObject(value)) return Object.keys(value).length === 0;
  return value === null || value === "";
}

function walk(value: Json, path: string, key: string, problems: string[]): void {
  if (typeof value === "string") {
    if (!ID_KEYS.has(key)) {
      if (HEX_RUN.test(value)) problems.push(`${path}: contains a hex string of 32+ characters`);
      else if (BASE64_RUN.test(value)) problems.push(`${path}: contains a base64-like string of 40+ characters`);
    }
    if (SENSITIVE_KEY.test(key) && value !== "" && !value.startsWith("=")) {
      problems.push(`${path}: key "${key}" holds a literal value instead of an expression or credential reference`);
    }
    if (key === "convexSiteUrl" && value !== CONVEX_URL_PLACEHOLDER) {
      problems.push(`${path}: convexSiteUrl must be ${CONVEX_URL_PLACEHOLDER}`);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => walk(item, `${path}[${i}]`, key, problems));
    return;
  }
  if (!isObject(value)) return;

  if (key === "credentials") {
    for (const [type, ref] of Object.entries(value)) {
      if (isObject(ref) && "data" in ref) problems.push(`${path}.${type}: credential object has a "data" key`);
    }
  }
  if (typeof value.type === "string" && "data" in value && "name" in value && "id" in value && isObject(value.data)) {
    problems.push(`${path}: looks like an exported credential with a "data" key`);
  }
  if (value.name === "convexSiteUrl" && typeof value.value === "string" && value.value !== CONVEX_URL_PLACEHOLDER) {
    problems.push(`${path}: convexSiteUrl must be ${CONVEX_URL_PLACEHOLDER}`);
  }
  for (const [k, v] of Object.entries(value)) {
    walk(v, `${path}.${k}`, k, problems);
  }
}

export function checkWorkflowJson(text: string, file: string): string[] {
  const problems: string[] = [];
  if (DISCORD_WEBHOOK.test(text)) problems.push("contains a Discord webhook URL (discord.com/api/webhooks)");

  let parsed: Json;
  try {
    parsed = JSON.parse(text) as Json;
  } catch (error) {
    return [`${file}: not valid JSON (${error instanceof Error ? error.message : String(error)})`];
  }

  const workflows = Array.isArray(parsed) ? parsed : [parsed];
  workflows.forEach((workflow, i) => {
    if (!isObject(workflow)) return;
    const base = Array.isArray(parsed) ? `$[${i}]` : "$";
    if ("pinData" in workflow && !isEmpty(workflow.pinData)) {
      problems.push(`${base}.pinData: pinned test data must be removed before committing`);
    }
    walk(workflow, base, "", problems);
  });

  return problems.map((p) => (p.startsWith(file) ? p : `${file}: ${p}`));
}

function collectJsonFiles(target: string): string[] {
  const stat = statSync(target);
  if (stat.isFile()) return [target];
  return readdirSync(target)
    .sort()
    .flatMap((entry) => {
      const full = join(target, entry);
      if (statSync(full).isDirectory()) return collectJsonFiles(full);
      return entry.endsWith(".json") ? [full] : [];
    });
}

function main(args: string[]): number {
  const targets = args.length > 0 ? args : [resolve(fileURLToPath(import.meta.url), "../../workflows")];
  const files = targets.flatMap(collectJsonFiles);
  if (files.length === 0) {
    console.error("check-no-secrets: no .json files found in " + targets.join(", "));
    return 1;
  }
  let failed = 0;
  for (const file of files) {
    const problems = checkWorkflowJson(readFileSync(file, "utf8"), file);
    if (problems.length > 0) {
      failed++;
      for (const problem of problems) console.error("FAIL " + problem);
    }
  }
  if (failed > 0) {
    console.error(`check-no-secrets: ${failed} of ${files.length} file(s) failed`);
    return 1;
  }
  console.log(`check-no-secrets: ${files.length} file(s) clean`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
