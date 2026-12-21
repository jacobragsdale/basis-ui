/* What a user reads for a column, a group and a measure: the layout's title, or the name made readable. The engine
 * makes its own headers readable the same way, which `tests/browser/grid-names.test.tsx` holds this one to. */

import { describe, expect, test } from "vite-plus/test";

import { engineLayout } from "#grid/engine-layout.ts";
import { columnTitle, groupTitle, measureTitle } from "#grid/names.ts";
import { parseLayout } from "#layout/layout.ts";
import type { LayoutInput, LayoutMeasureInput } from "#layout/layout.ts";
import { measureWidthKey, treeWidthKey, withWidths } from "#layout/widths.ts";

/** What `measure` is called in a layout with `titles`. */
function called(measure: LayoutMeasureInput, titles: LayoutInput["titles"] = {}): string {
  const layout = parseLayout({ measures: [measure], titles });
  const [first] = layout.measures;
  if (first === undefined) {
    throw new Error("The layout has no measure.");
  }
  return measureTitle(layout, first);
}

describe("the names a user reads", () => {
  test("are a column's title, or its name made readable, and a group column's levels by theirs", () => {
    const layout = parseLayout({
      group_by: ["fund", "asset_class", "ccy"],
      titles: { fund: "Portfolio" },
    });
    expect(columnTitle(layout, "fund")).toBe("Portfolio");
    expect(columnTitle(layout, "daily_pnl_usd")).toBe("Daily P&L (USD)");
    expect(groupTitle(layout)).toBe("Portfolio › Asset class › CCY");
    expect([groupTitle(parseLayout({})), groupTitle(null)]).toStrictEqual(["Group", "Group"]);
  });

  test("say how a measure is computed and shown, so that no two of them read the same", () => {
    const column = "daily_pnl_usd";
    expect(called({ aggregate: "sum", column })).toBe("Sum of Daily P&L (USD)");
    expect(called({ aggregate: "sum", column, show_as: "percent_of_grand_total" })).toBe(
      "Sum of Daily P&L (USD), % of total",
    );
    expect(called({ aggregate: "sum", column, show_as: "running_total" })).toBe(
      "Sum of Daily P&L (USD), running total",
    );
    expect(called({ aggregate: "weighted_mean", column: "ytm", weight: "market_value" })).toBe(
      "Weighted mean of YTM by Market value",
    );
    expect(
      [0.07, 0.95, 0.995].map((percentile) =>
        called({ aggregate: "percentile", column: "spread", percentile }),
      ),
    ).toStrictEqual(["P7 of Spread", "P95 of Spread", "P99.5 of Spread"]);
    expect(called({ aggregate: "count_all" })).toBe("Count rows");
  });

  test("are a measure's own title where the layout gives one, and its column's within its name", () => {
    const titles = { par: "Face" };
    expect(called({ aggregate: "sum", column: "par", title: "Notional" }, titles)).toBe("Notional");
    expect(called({ aggregate: "max", column: "par" }, titles)).toBe("Max of Face");
  });
});

describe(engineLayout, () => {
  test("titles each measure without one, and leaves the row key's digits ungrouped unless the layout formats it", () => {
    const layout = parseLayout({
      group_by: ["fund"],
      measures: [
        { aggregate: "sum", column: "par", title: "Notional" },
        { aggregate: "mean", column: "par" },
      ],
    });
    const sent = engineLayout(layout, "trade_id");
    expect(sent.measures?.map(({ title }) => title)).toStrictEqual(["Notional", "Mean of Par"]);
    expect(sent.formats).toStrictEqual({ trade_id: { thousands: false } });
    expect(engineLayout(layout, undefined).formats).toStrictEqual({});
    const formatted = parseLayout({ formats: { trade_id: { thousands: true } } });
    expect(engineLayout(formatted, "trade_id").formats).toStrictEqual(formatted.formats);
  });

  test("is the same whatever the widths, so sizing a column sends the engine nothing", () => {
    const layout = parseLayout({
      group_by: ["fund"],
      measures: [{ aggregate: "sum", column: "par" }],
    });
    const sized = withWidths(layout, { [measureWidthKey(0)]: 90, [treeWidthKey]: 300 });
    expect(sized).not.toStrictEqual(layout);
    expect(engineLayout(sized, undefined)).toStrictEqual(engineLayout(layout, undefined));
  });
});
