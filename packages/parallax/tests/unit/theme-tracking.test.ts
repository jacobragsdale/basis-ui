/* A token's letter spacing in pixels, as a canvas's `letterSpacing` takes it, whatever unit CSS wrote it in. */

import { expect, test } from "vite-plus/test";

import { trackingOf } from "#theme/read.ts";

test.each([
  { fontSize: "14px", letterSpacing: "-0.006em", pixels: -0.084, root: "16px" },
  { fontSize: "14px", letterSpacing: "0.5px", pixels: 0.5, root: "16px" },
  { fontSize: "14px", letterSpacing: "-0.01rem", pixels: -0.2, root: "20px" },
  { fontSize: "14px", letterSpacing: "0.05REM", pixels: 0.8, root: "16px" },
  { fontSize: "10px", letterSpacing: ".1em", pixels: 1, root: "16px" },
  { fontSize: "10px", letterSpacing: "+2px", pixels: 2, root: "16px" },
  { fontSize: "14px", letterSpacing: "normal", pixels: 0, root: "16px" },
  { fontSize: "14px", letterSpacing: "0.5ex", pixels: 0, root: "16px" },
])("$letterSpacing of $fontSize text, with a $root root, is $pixels px", (spacing) => {
  const tracking = trackingOf(spacing.letterSpacing, spacing.fontSize, spacing.root);
  expect(tracking.endsWith("px")).toBe(true);
  expect(Number(tracking.slice(0, -"px".length))).toBeCloseTo(spacing.pixels, 9);
});
