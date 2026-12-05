/* The option bags of `@basis/ui/dates`, `/numbers`, `/utils` and the formatter take `undefined` for any option they
 * leave optional, as the components' props do, so a component's optional prop passes straight through under
 * `exactOptionalPropertyTypes`. Each test is a wrapper an app writes, whose options are its own optional props; it
 * compiles only while the bag takes `undefined`, which `vp check` proves, and it runs as the bag's defaults say. */

import { describe, expect, test } from "vite-plus/test";

import { createFormatter } from "#format/format.ts";
import { settlementDate } from "#dates/settlement.ts";
import { relativeTime } from "#dates/staleness.ts";
import { addTenor } from "#dates/tenor.ts";
import { formatThirtySeconds } from "#numbers/thirty-seconds.ts";
import type { ThirtySecondsPrecision } from "#numbers/thirty-seconds.ts";
import { debounce } from "#utils/timing.ts";

/** A wrapper's props, each optional and passed through to the bag as it is. */
interface Passed {
  readonly days?: number | undefined;
  readonly endOfMonth?: boolean | undefined;
  readonly now?: Temporal.Instant | undefined;
  readonly decimals?: number | undefined;
  readonly precision?: ThirtySecondsPrecision | undefined;
  readonly signal?: AbortSignal | undefined;
}

const unset: Passed = {};
const tradeDate = Temporal.PlainDate.from("2026-12-04");

describe("an option left undefined takes the bag's default", () => {
  test("in @basis/ui/dates", () => {
    const { days, endOfMonth, now } = unset;
    expect(settlementDate(tradeDate, { calendar: undefined, days }).toString()).toBe("2026-12-07");
    expect(
      addTenor(
        Temporal.PlainDate.from("2026-02-28"),
        { count: 1, unit: "M" },
        { endOfMonth },
      ).toString(),
    ).toBe("2026-03-28");
    const then = Temporal.Instant.from("2026-12-04T15:00:00Z");
    expect(relativeTime(then, { now: now ?? then.add({ minutes: 4 }), style: undefined })).toBe(
      "4 min. ago",
    );
  });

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
