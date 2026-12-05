import { describe, expect, test } from "vite-plus/test";

import { formatThirtySeconds, parsePrice32 } from "#numbers/index.ts";

/** The price a text reads as, or the reason it reads as none. */
function read(text: string): number | string {
  const result = parsePrice32(text);
  return result.ok ? result.value : result.reason;
}

describe("parsePrice32", () => {
  test.each([
    ["99-16", 99.5],
    ["99-16+", 99.515625],
    ["99-162", 99.5078125],
    ["99-164", 99.515625],
    ["99-160", 99.5],
    ["99-167", 99.52734375],
    ["100-00", 100],
    ["101-31+", 101.984375],
    ["0-04", 0.125],
    ["99.5", 99.5],
    ["99.515625", 99.515625],
    ["99.50", 99.5],
    ["99.", 99],
    [".5", 0.5],
    ["99", 99],
    ["  99-16  ", 99.5],
  ])("reads %s as %s", (text, value) => {
    expect(read(text)).toBe(value);
  });

  test.each([
    ["", "Enter a price, such as 99-16 or 99.5."],
    ["   ", "Enter a price, such as 99-16 or 99.5."],
    ["-99-16", '"-99-16" is negative: a price is above zero, such as 99-16.'],
    ["-99.5", '"-99.5" is negative: a price is above zero, such as 99-16.'],
    ["99-32", '"99-32" has more than 31 32nds: a point has 32, so write 00 to 31.'],
    [
      "99-1",
      '"99-1" is not a price: write it in 32nds as 99-16, 99-16+ for a half or 99-162 for eighths, or as a decimal such as 99.5.',
    ],
    [
      "99-16++",
      '"99-16++" is not a price: write it in 32nds as 99-16, 99-16+ for a half or 99-162 for eighths, or as a decimal such as 99.5.',
    ],
    [
      "99-168",
      '"99-168" is not a price: write it in 32nds as 99-16, 99-16+ for a half or 99-162 for eighths, or as a decimal such as 99.5.',
    ],
    [
      "99-16 1/2",
      '"99-16 1/2" is not a price: write it in 32nds as 99-16, 99-16+ for a half or 99-162 for eighths, or as a decimal such as 99.5.',
    ],
    [
      "1e2",
      '"1e2" is not a price: write it in 32nds as 99-16, 99-16+ for a half or 99-162 for eighths, or as a decimal such as 99.5.',
    ],
    [
      "99.51",
      '"99.51" falls between two eighths of a 32nd: the nearest price is 99-163, or write it in 32nds.',
    ],
    ["99999999999999999", '"99999999999999999" is too large for a price.'],
  ])("refuses %j: %s", (text, reason) => {
    expect(read(text)).toBe(reason);
  });

  test("reads back every price formatThirtySeconds writes from 98 to 102, 256ths of a point apart", () => {
    const eighthsPerPoint = 256;
    const prices = Array.from(
      { length: 4 * eighthsPerPoint + 1 },
      (_entry, step) => 98 + step / eighthsPerPoint,
    );
    const readBack = prices.map((price) => read(formatThirtySeconds(price)));
    expect(readBack).toStrictEqual(prices);
  });

  test("reads a decimal on a 256th as the price its 32nds read as", () => {
    expect([read("99.5078125"), read("99-162")]).toStrictEqual([99.5078125, 99.5078125]);
  });
});
