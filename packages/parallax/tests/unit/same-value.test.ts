import { describe, expect, test } from "vite-plus/test";

import { sameValue } from "#react/same-value.ts";

describe(sameValue, () => {
  test("tells plain data equal by its values, as its JSON would, without writing any", () => {
    const layout = {
      chart: { kind: "line", y: ["close", "open"] },
      filters: [],
      formats: { close: null },
    };
    expect(sameValue(layout, structuredClone(layout))).toBe(true);
    expect(sameValue({ one: 1, two: [2, 3] }, { two: [2, 3], one: 1 })).toBe(true);
    expect(sameValue(Number.NaN, Number.NaN)).toBe(true);
  });

  test("tells apart a changed value, a missing or added key, an array from an object, and null", () => {
    const sizes = { outer: { height: 300, width: 400 }, plot: { height: 260, width: 380 } };
    expect(sameValue(sizes, { ...sizes, plot: { height: 260, width: 381 } })).toBe(false);
    expect(sameValue({ one: 1 }, { one: 1, two: 2 })).toBe(false);
    expect(sameValue({ one: 1, two: undefined }, { one: 1, three: undefined })).toBe(false);
    expect(sameValue([1, 2], { 0: 1, 1: 2 })).toBe(false);
    expect(sameValue([1, 2], [1, 2, 3])).toBe(false);
    expect(sameValue({ one: null }, { one: {} })).toBe(false);
    expect(sameValue("1", 1)).toBe(false);
  });
});
