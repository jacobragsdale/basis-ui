// Sequential and diverging heat-scale checks for `checkTheme`.

import { converter } from "culori";
import type { Color } from "culori";

const toOklch = converter("oklch");
const sequentialSteps = 9;
const divergingMinimum = 8;

interface HeatScaleCheck {
  readonly colour: (name: string) => Color;
  readonly report: (tokens: readonly [string, string], what: string, fix: string) => void;
}

/** Checks that `seq-1` through `seq-9` move monotonically in OKLCH lightness. */
function checkSequential(check: HeatScaleCheck): void {
  const steps = Array.from(
    { length: sequentialSteps },
    (_slot, index) => `seq-${String(index + 1)}`,
  );
  const values = steps.map((name) => toOklch(check.colour(name)).l);
  const descending = (values.at(-1) ?? 0) < (values[0] ?? 0);
  for (let index = 1; index < steps.length; index += 1) {
    const prev = values[index - 1] ?? 0;
    const next = values[index] ?? 0;
    if (descending ? next >= prev : next <= prev) {
      const current = steps[index] ?? "seq-9";
      const before = steps[index - 1] ?? "seq-1";
      check.report(
        [current, before],
        `${current} breaks the sequential scale's monotonic lightness after ${before}`,
        "adjust charts.sequential.lightness so steps move monotonically",
      );
    }
  }
}

export { checkSequential, divergingMinimum };
