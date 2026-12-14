import { describe, expect, test } from "vite-plus/test";

import { createFormatter } from "#format/format.ts";
import { formatThirtySeconds } from "#numbers/thirty-seconds.ts";
import type { ThirtySecondsPrecision } from "#numbers/thirty-seconds.ts";
import { debounce } from "#utils/timing.ts";

interface Passed {
  readonly decimals?: number | undefined;
  readonly precision?: ThirtySecondsPrecision | undefined;
  readonly signal?: AbortSignal | undefined;
}

const unset: Passed = {};

describe("an option left undefined takes the bag's default", () => {
  test("in @basis/ui/numbers", () => {
    const { precision } = unset;
    expect(formatThirtySeconds(99.515625, { precision, rounding: undefined })).toBe("99-16+");
  });

  test("in the formatter", () => {
    const { decimals } = unset;
    const formatter = createFormatter({ decimals, negative: undefined, zone: undefined });
    expect(formatter.float(1234.5)).toBe("1,234.50");
  });

  test("in @basis/ui/utils", () => {
    const { signal } = unset;
    const calls: number[] = [];
    const run = debounce(
      (value: number) => {
        calls.push(value);
      },
      10,
      { edges: undefined, signal },
    );
    run(1);
    run.flush();
    expect(calls).toStrictEqual([1]);
  });
});
