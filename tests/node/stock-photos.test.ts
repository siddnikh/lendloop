import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { CATEGORY_STOCK, matchToolName, QUICK_PICKS, RULES, stockPhotoFor, stockPhotoForName, stockThumb } from "../../lib/stock-photos";

const file = (name: string) => stockPhotoForName(name)?.split("/").pop() ?? null;

test("every category has a stock photo", () => {
  expect(stockPhotoFor("power_tools")).toBe("/images/stock/cordless-drill.jpg");
  expect(stockPhotoFor("camping")).toBe("/images/stock/tent.jpg");
  expect(stockPhotoFor("other")).toBe("/images/stock/toolbox.jpg");
  expect(stockPhotoFor("appliances")).toBe("/images/stock/appliances.jpg");
  expect(stockPhotoFor("events")).toBe("/images/stock/events.jpg");
  expect(stockPhotoFor("sports")).toBe("/images/stock/sports.jpg");
});

test("every referenced stock photo and its thumbnail exist on disk", () => {
  const photos = [...Object.values(CATEGORY_STOCK), ...QUICK_PICKS.map((p) => p.photo), ...RULES.map((r) => r.photo)];
  for (const photo of photos) {
    expect(existsSync(join("public", photo)), photo).toBe(true);
    expect(existsSync(join("public", stockThumb(photo))), stockThumb(photo)).toBe(true);
  }
});

test.each([
  ["Bosch washing machine", "appliances"],
  ["Microwave oven", "appliances"],
  ["Singer sewing machine", "appliances"],
  ["Ninja air fryer", "appliances"],
  ["Dehumidifier", "appliances"],
  ["Steam iron", "appliances"],
  ["HD projector and screen", "events"],
  ["JBL Bluetooth speaker", "events"],
  ["Folding chairs (set of 6)", "events"],
  ["Fairy lights", "events"],
  ["Pop-up gazebo", "events"],
  ["Karaoke machine", "events"],
  ["Mountain bike", "sports"],
  ["Two-person kayak", "sports"],
  ["Inflatable paddleboard", "sports"],
  ["Thule roof box", "sports"],
  ["Tennis rackets", "sports"],
  ["Golf clubs", "sports"],
  ["Camping chairs", "camping"],
  ["Cool box", "camping"],
  ["Pressure cooker", "kitchen"],
  ["Soldering iron", "power_tools"],
  ["Table saw", "power_tools"],
  ["Impact driver", "power_tools"],
  ["Badminton set", "sports"],
])("%s → %s category", (name, category) => {
  expect(matchToolName(name)?.category).toBe(category);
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
  ["Washing machine", "washing-machine.jpg"],
  ["Microwave", "microwave.jpg"],
  ["Sewing machine", "sewing-machine.jpg"],
  ["Air fryer", "air-fryer.jpg"],
  ["Upright vacuum", "vacuum.jpg"],
  ["Steam iron", "steam-iron.jpg"],
  ["Projector", "projector.jpg"],
  ["Bluetooth speaker", "bluetooth-speaker.jpg"],
  ["Folding table", "folding-chairs.jpg"],
  ["String lights", "fairy-lights.jpg"],
  ["Gazebo", "gazebo.jpg"],
  ["Karaoke mic", "karaoke-mic.jpg"],
  ["Kids bicycle", "bicycle.jpg"],
  ["Kayak", "kayak.jpg"],
  ["SUP board", "paddleboard.jpg"],
  ["Roof box", "roof-box.jpg"],
  ["Badminton set", "badminton-set.jpg"],
  ["Badminton rackets", "badminton-set.jpg"],
  ["Tennis racket", "tennis-rackets.jpg"],
  ["Impact driver", "impact-driver.jpg"],
  ["DeWalt 18V impact driver", "impact-driver.jpg"],
  ["Hammer drill", "cordless-drill.jpg"],
  ["Golf bag", "golf-clubs.jpg"],
  ["Camping chair", "camping-chairs.jpg"],
  ["Coolbox", "cool-box.jpg"],
  ["Pram", "pram.jpg"],
  ["Content creator ring light", null],
  ["Board games", null],
])("%s → %s", (name, expected) => {
  expect(file(name)).toBe(expected);
});
