/* A pivot whose measures have titles, against the engine: it opens, and so does what is made of it: a drill into a
 * value, a grid of its rows, a waterfall of its first measure. */

import type { ReactNode } from "react";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { engineLayout } from "#chart/engine-layout.ts";
import { withGroupedBy, withoutArrangement } from "#grid/edit.ts";
import { parseLayout } from "#layout/layout.ts";
import type { LayoutInput } from "#layout/layout.ts";
import { drillLayout } from "#pivot/drill.ts";
import { moveMeasure } from "#pivot/measures.ts";
import { ParallaxProvider } from "#react/provider.tsx";

import { startWorker } from "./data.ts";
import { Pivot } from "./pivot.tsx";

const titled = parseLayout({
  group_by: ["fund"],
  measures: [
    {
      aggregate: "percentile",
      column: "market_value",
      percentile: 0.95,
      title: "P95 Market value",
    },
    { aggregate: "count_all", title: "Positions" },
  ],
  titles: { fund: "Fund" },
});

/** A page with a pivot of `layout`. */
function pivotOf(layout: LayoutInput): ReactNode {
  return (
    <ParallaxProvider worker={startWorker}>
      <Pivot layout={layout} />
    </ParallaxProvider>
  );
}

describe("a pivot with titled measures", () => {
  test.each([
    ["as titled", titled],
    ["drilled into a fund", drillLayout(titled, ["Atlas"])],
    ["cleared", withoutArrangement(titled)],
    ["grouped with its rows", withGroupedBy(titled, "desk")],
    [
      "drawn as a waterfall, which draws the first measure alone",
      engineLayout(parseLayout({ ...moveMeasure(titled, 1, -1), chart: { kind: "waterfall" } })),
    ],
  ])("opens %s", async (_name, layout) => {
    const screen = await render(pivotOf(layout));
    await expect.element(screen.getByLabelText("view")).toHaveTextContent("open");
    await expect.element(screen.getByLabelText("view error")).toHaveTextContent("");
  });
});
