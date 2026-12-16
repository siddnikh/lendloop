import { expect, test } from "vitest";
import { stockPhotoFor, stockPhotoForName } from "../../lib/stock-photos";

const file = (name: string) => stockPhotoForName(name)?.split("/").pop() ?? null;

test("every category has a stock photo", () => {
  expect(stockPhotoFor("power_tools")).toBe("/images/stock/cordless-drill.jpg");
  expect(stockPhotoFor("camping")).toBe("/images/stock/tent.jpg");
  expect(stockPhotoFor("other")).toBe("/images/stock/toolbox.jpg");
});

test.each([
  ["Bosch cordless drill", "cordless-drill.jpg"],
  ["Makita circular saw", "circular-saw.jpg"],
  ["Jigsaw", "circular-saw.jpg"],
  ["Jig saw", "circular-saw.jpg"],
  ["Aluminium step ladder", "step-ladder.jpg"],
  ["Big wheelbarrow", "wheelbarrow.jpg"],
  ["Two-burner camping stove", "camping-stove.jpg"],
  ["KitchenAid stand mixer", "stand-mixer.jpg"],
  ["Hedge trimmer", "hedge-trimmer.jpg"],
  ["Four-person tent", "tent.jpg"],
  ["Kärcher pressure washer", "pressure-washer.jpg"],
  ["Carpet cleaner", "carpet-cleaner.jpg"],
  ["Orbital sander", "sander.jpg"],
  ["Petrol lawn mower", "lawn-mower.jpg"],
  ["Claw hammer", "hand-tools.jpg"],
  ["Socket wrench set", "hand-tools.jpg"],
  ["Screwdriver set", "hand-tools.jpg"],
  ["Metal toolbox", "toolbox.jpg"],
  ["Content creator ring light", null],
  ["Board games", null],
])("%s → %s", (name, expected) => {
  expect(file(name)).toBe(expected);
});
