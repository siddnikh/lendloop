import { describe, expect, test } from "vitest";
import { AVATAR_TONES, avatarTone, YOU_TONE } from "../../lib/avatar";

describe("avatarTone", () => {
  test("the same name always gets the same tone", () => {
    expect(avatarTone("Lena")).toEqual(avatarTone("Lena"));
    expect(avatarTone(" lena ")).toEqual(avatarTone("Lena"));
  });

  test("never hands out the marigold reserved for You", () => {
    const names = ["Lena", "Sam", "Maya", "Arjun", "Priya", "Tomás", "Neighbour", "Ola", "Wei", "Zoë"];
    for (const name of names) expect(avatarTone(name)).not.toEqual(YOU_TONE);
    expect(AVATAR_TONES.some((tone) => tone.bg === YOU_TONE.bg)).toBe(false);
  });

  test("spreads names across every tone", () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => avatarTone(`person-${i}`).bg));
    expect(used.size).toBe(AVATAR_TONES.length);
  });
});
