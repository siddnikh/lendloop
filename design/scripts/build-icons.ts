// Custom icons on Lucide's grid (24px, 2px stroke, round caps and joins, currentColor) so they sit
// next to Lucide UI icons without looking like a second family. Run: bun design/scripts/build-icons.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = join(import.meta.dir, "..", "assets", "icons");

export const categoryIcons: Record<string, { label: string; d: string[] }> = {
  "power-tools": {
    label: "Power tools",
    d: [
      "M4 5h10a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
      "M16 6.5h2.5v3H16",
      "M18.5 8H21",
      "M7 11l-1 7h5l1-7",
      "M5 18h7a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-1a1 1 0 0 1 1-1z",
    ],
  },
  garden: {
    label: "Garden",
    d: [
      "M12 21v-9",
      "M12 14c-4 0-7-2.5-7-6.5 4 0 7 2.5 7 6.5z",
      "M12 12c0-3.5 2.5-6 6.5-6 0 3.5-2.5 6-6.5 6z",
      "M6 21h12",
    ],
  },
  kitchen: {
    label: "Kitchen",
    d: [
      "M5 10h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z",
      "M3 11.5h2",
      "M19 11.5h2",
      "M4 7h16",
      "M12 4v3",
    ],
  },
  camping: {
    label: "Camping",
    d: ["M3.5 20 12 4l8.5 16", "M2 20h20", "M9.5 20 12 15l2.5 5"],
  },
  cleaning: {
    label: "Cleaning",
    d: [
      "M9 3h6v4H9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z",
      "M15 4.5h3",
      "M10 7v2",
      "M8 9h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z",
      "M20.5 3h.01",
      "M20.5 6.5h.01",
    ],
  },
  other: {
    label: "Other",
    d: ["M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z", "M3 7.5l9 4.5 9-4.5", "M12 12v9"],
  },
};

export const stateIcons: Record<string, { label: string; d: string[]; lucide: string }> = {
  available: {
    label: "Available",
    lucide: "CircleCheck",
    d: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M8.5 12.5 11 15l4.5-5"],
  },
  requested: {
    label: "Requested",
    lucide: "Clock",
    d: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 7v5l3 2"],
  },
  "on-loan": {
    label: "On loan",
    lucide: "ArrowRightLeft",
    d: ["M16 3l4 4-4 4", "M20 7H8", "M8 21l-4-4 4-4", "M4 17h12"],
  },
  overdue: {
    label: "Overdue",
    lucide: "AlarmClock",
    d: ["M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", "M12 9v4", "M12 16.5h.01", "M5 3 2 6", "M19 3l3 3"],
  },
  returned: {
    label: "Returned",
    lucide: "Undo2",
    d: ["M9 14 4 9l5-5", "M4 9h10.5a5.5 5.5 0 0 1 0 11H11"],
  },
  declined: {
    label: "Declined",
    lucide: "CircleX",
    d: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M15 9l-6 6", "M9 9l6 6"],
  },
  "trusted-lender": {
    label: "Trusted Lender",
    lucide: "ShieldCheck",
    d: ["M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z", "M9 12l2 2 4-4"],
  },
  "reminder-sent": {
    label: "Reminder sent",
    lucide: "BellRing",
    d: ["M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z", "M10 21h4"],
  },
};

const icon = (d: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d
    .map((p) => `<path d="${p}"/>`)
    .join("")}</svg>\n`;

if (import.meta.main) {
  for (const [dir, set] of [["category", categoryIcons], ["state", stateIcons]] as const) {
    mkdirSync(join(out, dir), { recursive: true });
    for (const [name, { d }] of Object.entries(set)) writeFileSync(join(out, dir, `${name}.svg`), icon(d));
  }
  console.log("icons written");
}
