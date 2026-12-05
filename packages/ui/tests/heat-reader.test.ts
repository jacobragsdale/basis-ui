// @vitest-environment happy-dom
/* The heat cell's measures read colours back from one canvas, and the inks' colours once until the theme changes.
 * DataTable's search texts and a calendar's years, like the measures, write nothing back on a hit, which nothing can
 * see: a spy on Map's or WeakMap's set recurses into itself, so their tests are those of the search and the calendar. */

import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { shownStep } from "#components/heat.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the heat cell's measures", () => {
  test("read colours back from one canvas for every step", () => {
    const made = vi.spyOn(document, "createElement");
    for (const token of ["seq-1", "seq-5", "div-2", "div-9"] as const) {
      shownStep(token);
    }
    expect(made.mock.calls.filter(([tag]) => tag === "canvas").length).toBeLessThanOrEqual(1);
  });
});
