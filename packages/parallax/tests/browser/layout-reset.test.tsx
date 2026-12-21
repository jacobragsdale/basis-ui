/* A layout the page takes back to one it gave before, as a "reset" button does: the chart and the grid show it, not
 * the change their user had made to it. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { useState } from "react";
import type { ReactNode } from "react";
import { expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { useGridLayout } from "#grid/use-grid-layout.ts";
import { parseLayout } from "#layout/layout.ts";
import type { LayoutInput } from "#layout/layout.ts";
import { ParallaxProvider } from "#react/provider.tsx";

import { plotOf, summaryOf } from "./chart-reads.ts";
import { PricesChart } from "./charts.tsx";
import { startWorker } from "./data.ts";

const line = { chart: { kind: "line", x: "date", y: ["close"] } } satisfies LayoutInput;
const byFund = { sort: [{ column: "fund" }] } satisfies LayoutInput;
const byDesk = { sort: [{ column: "desk" }] } satisfies LayoutInput;

/** A chart whose layout the page holds, and puts back to the first. */
function SavedChart(): ReactNode {
  const [layout, setLayout] = useState<LayoutInput>(line);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setLayout(line);
        }}
      >
        Reset
      </button>
      <PricesChart layout={layout} onLayoutChange={setLayout} />
    </>
  );
}

test("a chart goes back to the first layout the page gave it", async () => {
  const screen = await render(
    <ParallaxProvider worker={startWorker}>
      <SavedChart />
    </ParallaxProvider>,
  );
  await expect
    .poll(() => summaryOf(screen.container), { timeout: 20_000 })
    .toMatch(/points drawn$/u);
  plotOf(screen.container).dispatchEvent(
    new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "+" }),
  );
  await expect.poll(() => summaryOf(screen.container)).toContain("zoomed in");
  await screen.getByRole("button", { name: "Reset" }).click();
  await expect.poll(() => summaryOf(screen.container)).toMatch(/points drawn$/u);
});

/** The layout of a grid that keeps its own changes, given `layout` by the page. */
function Uncontrolled({ layout }: { readonly layout: LayoutInput }): ReactNode {
  const [shown, change] = useGridLayout({ layout });
  return (
    <button
      type="button"
      onClick={() => {
        change(parseLayout({ sort: [{ column: "market_value" }] }));
      }}
    >
      {shown.sort?.[0]?.column}
    </button>
  );
}

test("a grid that keeps its own changes goes back to a layout the page gave before", async () => {
  const screen = await render(<Uncontrolled layout={byFund} />);
  const sorted = screen.getByRole("button");
  await expect.element(sorted).toHaveTextContent("fund");
  await sorted.click();
  await expect.element(sorted).toHaveTextContent("market_value");
  await screen.rerender(<Uncontrolled layout={byDesk} />);
  await expect.element(sorted).toHaveTextContent("desk");
  await screen.rerender(<Uncontrolled layout={byFund} />);
  await expect.element(sorted).toHaveTextContent("fund");
});
