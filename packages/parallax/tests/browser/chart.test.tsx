import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { Chart } from "#chart/chart.tsx";
import type { Layout, LayoutInput } from "#layout/layout.ts";
import { ParallaxProvider } from "#react/provider.tsx";

import type { ChartSelection } from "#chart/scene.ts";

import { bonds, deskExposures, exposures, yields } from "./chart-data.ts";
import {
  colouredMiddleOf,
  fire,
  plotOf,
  rest,
  summaryOf,
  surfaceOf,
  sweep,
  wordsOf,
  zoomed,
} from "./chart-reads.ts";
import { PricesChart } from "./charts.tsx";
import { startWorker } from "./data.ts";

const candles = {
  chart: {
    kind: "candlestick",
    ohlc: { close: "close", high: "high", low: "low", open: "open" },
    x: "date",
  },
} satisfies LayoutInput;
const line = { chart: { kind: "line", x: "date", y: ["close"] } } satisfies LayoutInput;
/** How long a chart may take to draw first: the engine's worker starts with it, which a busy host slows. */
const firstDraw = { timeout: 20_000 } as const;

/** Renders a line chart of the prices, counting React's renders of it and keeping each layout it hands back, once it
 * has drawn and settled. */
async function countedLine(): Promise<{
  readonly root: HTMLElement;
  readonly renders: () => number;
  readonly layouts: readonly Layout[];
}> {
  let renders = 0;
  const layouts: Layout[] = [];
  const screen = await render(
    <ParallaxProvider worker={startWorker}>
      <PricesChart
        layout={line}
        onRender={() => {
          renders += 1;
        }}
        onLayoutChange={(layout) => {
          layouts.push(layout);
        }}
      />
    </ParallaxProvider>,
  );
  await expect.poll(() => summaryOf(screen.container), firstDraw).toMatch(/points drawn$/u);
  // Whatever React rendered while the chart loaded and laid itself out is done.
  await rest(300);
  return { layouts, renders: () => renders, root: screen.container };
}

afterEach(() => {
  document.documentElement.classList.remove("dark");
});

describe("Chart's small-data form", () => {
  test("draws rows the page holds as a bar chart, in the rows' order, with a text alternative", async () => {
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <Chart rows={exposures} kind="bar" x="sector" y="exposure" className="h-80 w-160" />
      </ParallaxProvider>,
    );
    await expect.poll(() => summaryOf(screen.container), firstDraw).toBe("3 groups");
    await expect
      .element(screen.getByRole("application"))
      .toHaveAccessibleName("Bar chart of sector from rows");
    const words = wordsOf(screen.container);
    // The groups in the rows' order, not the engine's alphabetical one.
    const order = ["Rates", "Credit", "Agency"].map((sector) => words.indexOf(`${sector}:`));
    expect(order).toStrictEqual(order.toSorted((first, second) => first - second));
    expect(order.every((at) => at >= 0)).toBe(true);
  });

  test("names a small donut's slices in a small legend, as a tile has no room for labels", async () => {
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <Chart rows={exposures} kind="pie" x="sector" y="exposure" className="h-44 w-60" />
      </ParallaxProvider>,
    );
    await expect.poll(() => summaryOf(screen.container), firstDraw).toBe("3 groups");
    const legend = (): string =>
      screen.container.querySelector("ul[data-slot=chart-legend]")?.textContent ?? "";
    await expect.poll(legend).toMatch(/Rates/u);
    expect(legend()).toMatch(/Credit/u);
    expect(legend()).toMatch(/Agency/u);
  });

  test("reads dates written as text, and draws a line of them", async () => {
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <Chart rows={yields} kind="line" x="date" y="yield" className="h-80 w-160" />
      </ParallaxProvider>,
    );
    await expect.poll(() => summaryOf(screen.container), firstDraw).toBe("5 points drawn");
    expect(wordsOf(screen.container)).toMatch(
      /yield: from 4\.1\d* at 2026-11-02 to 4\.25\d* at 2026-11-06/u,
    );
  });

  test("hides a series from its legend, and tells the page", async () => {
    const changes: Layout[] = [];
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <Chart
          rows={deskExposures}
          kind="bar"
          x="sector"
          y="exposure"
          series="desk"
          onLayoutChange={(layout) => {
            changes.push(layout);
          }}
          className="h-80 w-160"
        />
      </ParallaxProvider>,
    );
    const legend = screen.getByRole("group", { name: "Series" }).getByRole("button");
    await expect.element(legend.first()).toHaveAttribute("aria-pressed", "true");
    expect(legend.elements()).toHaveLength(2);
    await legend.first().click();
    await expect.element(legend.first()).toHaveAttribute("aria-pressed", "false");
    expect(changes.at(-1)?.chart?.hidden).toStrictEqual([legend.elements()[0]?.textContent]);
  });
});

/** A scatter of one bond, once it has drawn: its root and the middle of its dot. */
async function oneBond(onSelect: (selection: ChartSelection | null) => void): Promise<{
  readonly root: HTMLElement;
  readonly middle: { readonly x: number; readonly y: number };
}> {
  const screen = await render(
    <ParallaxProvider worker={startWorker}>
      <Chart
        rows={bonds.slice(1, 2)}
        kind="scatter"
        x="duration"
        y="spread"
        settings={{ fit: "fit", id: "cusip", size: "dv01", tooltip: ["issuer"] }}
        onSelect={onSelect}
        className="h-80 w-160"
      />
    </ParallaxProvider>,
  );
  await expect.poll(() => summaryOf(screen.container), firstDraw).toBe("1 dot");
  // The axes' font may arrive after the first frame, and move the dot over as their labels take their width in it.
  await document.fonts.ready;
  await rest(50);
  return { middle: colouredMiddleOf(screen.container), root: screen.container };
}

describe("a scatter of a few rows, drawn as dots", () => {
  test("says how many dots it draws, and where each series' lowest and highest are, by id", async () => {
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <Chart
          rows={bonds}
          kind="scatter"
          x="duration"
          y="spread"
          settings={{ fit: "fit", id: "cusip", size: "dv01", tooltip: ["issuer"] }}
          className="h-80 w-160"
        />
      </ParallaxProvider>,
    );
    await expect.poll(() => summaryOf(screen.container), firstDraw).toBe("3 dots");
    await expect
      .element(screen.getByRole("application"))
      .toHaveAccessibleName("Scatter plot of spread from rows");
    expect(wordsOf(screen.container)).toContain("from 80.00 (ATL000A02) to 130.00 (COB002A08)");
  });

  test("names a dot in its tooltip, with its values as the engine wrote them", async () => {
    const { root, middle } = await oneBond(() => {
      // The tooltip's test clicks nothing.
    });
    fire(root, "pointermove", middle);
    await expect
      .poll(() => root.querySelector('[data-slot="chart-tip-title"]')?.textContent)
      .toBe("BEA001A04");
    const rows = [...root.querySelectorAll('[data-slot="chart-tip-row"]')].map(
      (row) => row.textContent,
    );
    expect(rows).toStrictEqual([
      "90.00spread",
      "5.00duration",
      "4,000.00dv01",
      "90.00fit",
      "Beacon Corpissuer",
    ]);
  });

  test("selects a dot by its id when clicked, and clears it on a second click", async () => {
    const selections: (ChartSelection | null)[] = [];
    const { root, middle } = await oneBond((selection) => {
      selections.push(selection);
    });
    const selected = { column: "cusip", label: "BEA001A04", value: "BEA001A04" };
    fire(root, "click", middle);
    expect(selections).toStrictEqual([selected]);
    // A click off the dots after the second changes nothing more.
    fire(root, "click", middle);
    fire(root, "click", { x: 4, y: 4 });
    expect(selections).toStrictEqual([selected, null]);
  });
});

describe("Chart over a dataset", () => {
  test("opens below the page that loads its data, and says what it draws", async () => {
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <PricesChart layout={candles} />
      </ParallaxProvider>,
    );
    await expect.poll(() => summaryOf(screen.container), firstDraw).toMatch(/candles$/u);
    await expect
      .element(screen.getByRole("application"))
      .toHaveAccessibleName("Candlestick chart of date from prices");
    expect(wordsOf(screen.container)).toMatch(/Week of 2024-12-30: opens at [\d.]+/u);
  });

  test("follows the pointer without rendering", async () => {
    const { root, renders } = await countedLine();
    const settled = renders();
    sweep(root);
    await vi.waitFor(() => {
      expect(root.querySelector('[role="tooltip"]')?.hasAttribute("hidden")).toBe(false);
    });
    expect(root.querySelectorAll('[data-slot="chart-tip-row"]')).toHaveLength(1);
    expect(renders()).toBe(settled);
  });

  test("zooms with the wheel, rendering once, when the wheel rests and the layout records the zoom", async () => {
    const { root, renders, layouts } = await countedLine();
    const settled = renders();
    for (let step = 0; step < 10; step += 1) {
      fire(root, "wheel", { deltaY: -100, x: 300, y: 120 });
    }
    await expect.poll(() => summaryOf(root)).toContain("zoomed in");
    await expect.poll(() => layouts.map((layout) => zoomed(layout))).toStrictEqual([true]);
    await rest(600);
    expect(layouts).toHaveLength(1);
    expect(renders() - settled).toBeLessThanOrEqual(1);
  });

  test("records no zoom once it is gone, when the wheel would have rested after", async () => {
    const onLayoutChange = vi.fn<(layout: Layout) => void>();
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <PricesChart layout={line} onLayoutChange={onLayoutChange} />
      </ParallaxProvider>,
    );
    await expect.poll(() => summaryOf(screen.container), firstDraw).toMatch(/points drawn$/u);
    fire(screen.container, "wheel", { deltaY: -100, x: 300, y: 120 });
    await screen.unmount();
    await rest(600);
    expect(onLayoutChange).not.toHaveBeenCalled();
  });

  test("repaints in the page's mode when it changes", async () => {
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <PricesChart layout={line} />
      </ParallaxProvider>,
    );
    await expect.poll(() => summaryOf(screen.container), firstDraw).toMatch(/points drawn$/u);
    const light = surfaceOf(screen.container);
    document.documentElement.classList.add("dark");
    await expect.poll(() => surfaceOf(screen.container)).not.toBe(light);
  });

  test("says what is wrong with a layout it cannot draw", async () => {
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <PricesChart layout={{ ...line, expand_depth: -1 }} />
      </ParallaxProvider>,
    );
    await expect.element(screen.getByRole("alert")).toBeVisible();
    expect(screen.getByRole("alert").element().textContent).toMatch(
      /^ERROR The layout is not valid at expand_depth: /u,
    );
    expect(plotOf(screen.container).getAttribute("aria-label")).toBe("Chart");
  });
});
