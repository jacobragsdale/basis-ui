/* The formatter's 15 significant digits read from `toExponential`'s 16 agree with those read from the double's exact
 * value in BigInt, digit for digit and exponent for exponent, over doubles of every exponent, the decimals a desk
 * types, ties at the 16th digit, carries, subnormals and the ends of the range. The formatter's own fixtures, written
 * by parallax's Rust, are format.test.ts's. */

import { describe, expect, test } from "vite-plus/test";

import { exactFifteenDigits, fifteenDigits } from "#format/digits.ts";

/** A small deterministic generator, a 64-bit linear congruential one, so a failure names the same double every run.
 * Its high bits are well mixed, so each draw is its state's top 64 of 128. */
function generator(seed: bigint): () => bigint {
  const modulus = 2n ** 128n;
  const multiplier = 0x23_60_ed_05_1f_c6_5d_a4_43_85_df_64_9f_cc_f6_45n;
  let state = seed;
  return () => {
    state = (state * multiplier + 1n) % modulus;
    return state / 2n ** 64n;
  };
}

/** The positive finite double whose bits are `bits` with the sign cleared, or `undefined` for an infinity or NaN. */
function doubleOf(bits: bigint): number | undefined {
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, bits % 2n ** 63n);
  const value = view.getFloat64(0);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** The doubles where the two disagree, with both answers. */
function disagreements(values: readonly number[]): string[] {
  return values.flatMap((value) => {
    const quick = fifteenDigits(value);
    const exact = exactFifteenDigits(value);
    return quick[0] === exact[0] && quick[1] === exact[1]
      ? []
      : [`${String(value)}: ${quick.join("e")} against ${exact.join("e")}`];
  });
}

describe("fifteen digits from toExponential", () => {
  test("agree with the exact digits over 40,000 doubles of every exponent", () => {
    const next = generator(0x9e_37_79_b9_7f_4a_7c_15n);
    const values = Array.from({ length: 40_000 }, () => doubleOf(next())).filter(
      (value): value is number => value !== undefined,
    );
    expect(disagreements(values)).toStrictEqual([]);
  });

  test("agree over the decimals a desk types: prices, amounts, rates and their sums", () => {
    const next = generator(0x12_34_56_78_9a_bc_de_f1n);
    const values: number[] = [];
    for (let index = 0; index < 40_000; index += 1) {
      const whole = Number(next() % 10_000_000_000n);
      const cents = Number(next() % 1_000_000n);
      values.push(
        whole / 100 + cents / 1e8,
        (whole + 1) / 1e4,
        0.1 * (index + 1) + 0.2,
        99 + index / 256,
      );
    }
    expect(disagreements(values)).toStrictEqual([]);
  });

  test("agree at ties and near-ties of the 16th digit, at carries, and at the ends of the range", () => {
    const written = [
      "2.2250738585072014e-308",
      "2.225073858507201e-308",
      "1.0000000000000005",
      "1.0000000000000004",
      "1.0000000000000007",
      "9.999999999999995",
      "9.999999999999996",
      "9.9999999999999995",
      "99999999999999.95",
      "999999999999999.5",
      "999999999999999.4",
      "0.0000000000000015",
      "1.234567890123455",
      "1.2345678901234549",
      "1.234567890123455e-200",
      "1.234567890123455e200",
    ];
    const values: number[] = [
      Number.MIN_VALUE,
      Number.MAX_VALUE,
      Number.MAX_SAFE_INTEGER,
      Number.EPSILON,
      0.1,
      0.3,
      1 / 3,
      2 / 3,
      ...written.map(Number),
      ...Array.from({ length: 1074 + 1024 }, (_unused, index) => 2 ** (index - 1074)),
      ...Array.from({ length: 616 }, (_unused, index) => Number(`1e${String(index - 307)}`)),
      ...Array.from({ length: 616 }, (_unused, index) => Number(`5e${String(index - 308)}`)),
      ...Array.from({ length: 2000 }, (_unused, index) =>
        Number(`1.00000000000000${String(index % 10)}5e${String((index % 40) - 20)}`),
      ),
    ];
    expect(
      disagreements(values.filter((value) => Number.isFinite(value) && value > 0)),
    ).toStrictEqual([]);
  });
});
