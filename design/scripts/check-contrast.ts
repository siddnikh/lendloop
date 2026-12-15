import { contrast, oklchToSrgb, toHex } from "./color";
import { avatarTones, dark, light, pairs } from "./tokens";

let failures = 0;
for (const [name, theme] of [["light", light], ["dark", dark]] as const) {
  for (const [k, v] of Object.entries(theme)) {
    if (!oklchToSrgb(v).inGamut) console.log(`  out of sRGB gamut: ${name} ${k}`);
  }
  console.log(`\n${name}`);
  for (const [fg, bg, min, note] of pairs) {
    const r = contrast(theme[fg], theme[bg]);
    const ok = r >= min;
    if (!ok) failures++;
    console.log(
      `${ok ? "PASS" : "FAIL"}  ${r.toFixed(2).padStart(5)}:1  (min ${min})  ${fg} ${toHex(oklchToSrgb(theme[fg]).rgb)} on ${bg} ${toHex(oklchToSrgb(theme[bg]).rgb)}  ${note}`,
    );
  }
}
// Euclidean distance in OKLab. 0.04 is roughly the point where two flat swatches stop looking alike.
const MIN_TONE_DISTANCE = 0.04;
const oklab = ([l, c, h]: [number, number, number]) => [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
for (const [name, theme] of [["light", light], ["dark", dark]] as const) {
  console.log(`\n${name} avatar tones (pairwise OKLab distance, min ${MIN_TONE_DISTANCE})`);
  for (let i = 0; i < avatarTones.length; i++) {
    for (let j = i + 1; j < avatarTones.length; j++) {
      const a = oklab(theme[avatarTones[i]]);
      const b = oklab(theme[avatarTones[j]]);
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const ok = d >= MIN_TONE_DISTANCE;
      if (!ok) failures++;
      console.log(`${ok ? "PASS" : "FAIL"}  ${d.toFixed(3)}  ${avatarTones[i]} vs ${avatarTones[j]}`);
    }
  }
}
console.log(failures ? `\n${failures} failing pair(s)` : "\nall pairs meet their minimum");
process.exit(failures ? 1 : 0);
