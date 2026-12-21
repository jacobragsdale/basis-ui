import { expect, expectTypeOf, test } from "vite-plus/test";

import { keys, mapValues } from "#utils/index.ts";

test("mapValues keeps the keys and replaces the values", () => {
  const prices = { bid: 99.5, offer: 101.25 };
  const shown = mapValues(prices, (price, key) => `${key}: ${price.toFixed(2)}`);
  expect(shown).toEqual({ bid: "bid: 99.50", offer: "offer: 101.25" });
  expectTypeOf(shown).toEqualTypeOf<Record<"bid" | "offer", string>>();
});

test("mapValues keeps a key named __proto__", () => {
  const parsed: Record<string, number> = { ["__proto__"]: 1 };
  expect(Object.keys(mapValues(parsed, String))).toEqual(["__proto__"]);
});

test("keys are typed by the object and leave out inherited ones", () => {
  const limits = { dv01: 50_000, notional: 25_000_000 };
  Object.setPrototypeOf(limits, { inherited: 1 });
  expect(keys(limits)).toEqual(["dv01", "notional"]);
  expectTypeOf(keys(limits)).toEqualTypeOf<("dv01" | "notional")[]>();
});
