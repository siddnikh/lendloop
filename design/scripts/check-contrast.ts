import { contrast, oklchToSrgb, toHex } from "./color";
import { dark, light, pairs } from "./tokens";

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
console.log(failures ? `\n${failures} failing pair(s)` : "\nall pairs meet their minimum");
process.exit(failures ? 1 : 0);
