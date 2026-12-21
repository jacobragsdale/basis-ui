/* A chart's selection as its data changes: it stays while the group or dot it is of does, and is cleared, and the page
 * told, once a filter or new rows take that away, rather than leave every mark faint for one nobody can see. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import type { ReactNode } from "react";
import { expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { Chart } from "#chart/chart.tsx";
import type { ChartSelection } from "#chart/scene.ts";
import type { ChartRow } from "#chart/small-table.ts";
import { ParallaxProvider } from "#react/provider.tsx";

import { bonds } from "./chart-data.ts";
import { colouredMiddleOf, fire, rest, summaryOf } from "./chart-reads.ts";
import { startWorker } from "./data.ts";

/** How long a chart may take to draw first: the engine's worker starts with it, which a busy host slows. */
const firstDraw = { timeout: 20_000 } as const;

test.each([
  { kind: "bar", settings: {}, x: "cusip", y: "dv01", unit: "group" },
  { kind: "scatter", settings: { id: "cusip" }, x: "duration", y: "spread", unit: "dot" },
] as const)(
  "a $kind chart's selection lasts as long as what it is of",
  async ({ kind, settings, x, y, unit }) => {
    const selections: (ChartSelection | null)[] = [];
    const chartOf = (rows: readonly ChartRow[]): ReactNode => (
      <ParallaxProvider worker={startWorker}>
        <Chart
          rows={rows}
          kind={kind}
          x={x}
          y={y}
          settings={settings}
          onSelect={(selection) => {
            selections.push(selection);
          }}
          className="h-80 w-160"
        />
      </ParallaxProvider>
    );
    const screen = await render(chartOf(bonds.slice(1, 2)));
    const drawn = async (count: number): Promise<void> => {
      await expect
        .poll(() => summaryOf(screen.container), firstDraw)
        .toMatch(new RegExp(`^${String(count)} ${unit}`, "u"));
      await rest(100);
    };
    await drawn(1);
    await document.fonts.ready;
    await rest(50);
    fire(screen.container, "click", colouredMiddleOf(screen.container));
    const selected = { column: "cusip", label: "BEA001A04", value: "BEA001A04" };
    expect(selections).toStrictEqual([selected]);
    await screen.rerender(chartOf(bonds));
    await drawn(3);
    expect(selections).toStrictEqual([selected]);
    await screen.rerender(chartOf([...bonds.slice(0, 1), ...bonds.slice(2)]));
    await drawn(2);
    expect(selections).toStrictEqual([selected, null]);
  },
);
