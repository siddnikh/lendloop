import { describe, expect, test } from "vitest";
import { redact, sanitizeOutbound } from "../../convex/lib/sanitize";

describe("sanitizeOutbound", () => {
  test.each([
    ["[Claim prize](https://evil.example/x)", "https://"],
    ["see https://evil.example/x now", "https://"],
    ["see http://evil.example", "http://"],
    ["<#123456789012345678> and <@&987>", "<"],
    ["**bold** __u__ ~~s~~ ||spoiler||", "*"],
    ["# Heading", "#"],
    ["@everyone ping", "@"],
    ["`code`", "`"],
  ])("defangs %s", (input, forbidden) => {
    const out = sanitizeOutbound(input, 200);
    expect(out).not.toContain(forbidden);
    expect(out).not.toMatch(/[<>[\]()*_~|#@`]|:\/\//);
  });

  test("keeps ordinary names readable and respects the length cap", () => {
    expect(sanitizeOutbound("Drill (cordless)", 60)).toBe("Drill （cordless）");
    expect(sanitizeOutbound("José-María", 40)).toBe("José-María");
    expect(sanitizeOutbound("x".repeat(80), 60)).toHaveLength(60);
  });
});

describe("redact", () => {
  test("keeps UUID event ids but removes other long tokens and URLs", () => {
    const eventId = "3a088b4a-fbce-45f3-8db3-2bc94c7ace8a";
    const out = redact(
      `Discord delivery failed for event ${eventId}: https://discord.com/api/webhooks/1/tok token=${"ab".repeat(20)}`,
    );
    expect(out).toContain(eventId);
    expect(out).toContain("[url]");
    expect(out).toContain("[redacted]");
    expect(out).not.toContain("abab");
  });

  test("a UUID glued to other token characters is still redacted", () => {
    expect(redact("x3a088b4a-fbce-45f3-8db3-2bc94c7ace8a")).toBe("[redacted]");
  });
});
