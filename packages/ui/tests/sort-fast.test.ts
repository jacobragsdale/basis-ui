/* sortBy and DataTable order two numbers, or two strings, without finding each one's kind among the nine it knows,
 * as most columns hold one or the other; mixed kinds order by kind as before. */

import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { compareValues, sortBy } from "#utils/sort.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ordering numbers and strings", () => {
  test("finds no kind for two numbers or two strings", () => {
    const found = vi.spyOn(Array.prototype, "findIndex");
    const prices = Array.from({ length: 200 }, (_unused, index) => ((index * 37) % 200) / 2);
    const names = prices.map((price) => `Bond ${String(price)}`);
    expect(sortBy(prices, [(price): number => price]).slice(0, 3)).toStrictEqual([0, 0.5, 1]);
    expect(sortBy(names, [(name): string => name]).slice(0, 3)).toStrictEqual([
      "Bond 0",
      "Bond 0.5",
      "Bond 1",
    ]);
    expect(found).not.toHaveBeenCalled();
  });

  test("orders mixed kinds by kind, as before: booleans, numbers, strings, then dates", () => {
    expect(compareValues(1, "1")).toBeLessThan(0);
    expect(compareValues(true, 0)).toBeLessThan(0);
    expect(compareValues(2n, 1)).toBeGreaterThan(0);
    expect(compareValues("b", "a", "desc")).toBeLessThan(0);
  });
});
