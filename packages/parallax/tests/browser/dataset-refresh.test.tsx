/* A dataset whose reload fails, in its fetch or in the engine: the rows loaded before it stay shown, sorting and
 * charting on, the grid's and the chart's status bars say that the refresh failed, and the next good one clears it. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { useState } from "react";
import type { ReactNode } from "react";
import { expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { Chart } from "#chart/chart.tsx";
import { Grid } from "#grid/grid.tsx";
import type { LayoutInput } from "#layout/layout.ts";
import { ParallaxProvider } from "#react/provider.tsx";
import { useDataset } from "#react/use-dataset.ts";

import { summaryOf } from "./chart-reads.ts";
import { countedBytes, startWorker } from "./data.ts";

/** What the source answers each time it is asked, in order. */
type Answer = () => ArrayBuffer;

const counted =
  (rows: number): Answer =>
  () =>
    countedBytes(rows);
const refused: Answer = () => {
  throw new Error("The API answered 503");
};
/** Bytes the engine reads, and refuses. */
const garbage: Answer = () => new TextEncoder().encode("not an Arrow stream").buffer;

const line: LayoutInput = { chart: { kind: "histogram", x: "value" } };

/** A grid and a chart of one dataset, whose source gives `answers` in turn, and what the dataset says of itself. */
function Page({ answers }: { readonly answers: Answer[] }): ReactNode {
  // oxlint-disable-next-line react/hook-use-state -- one source for the page's life.
  const [source] = useState(() => (): ArrayBuffer => (answers.shift() ?? refused)());
  const counts = useDataset("counts", source);
  const [layout, setLayout] = useState<LayoutInput>({});
  return (
    <div className="flex h-96 w-240">
      <Grid dataset={counts} layout={layout} />
      <Chart dataset={counts} layout={line} />
      <div>
        <button type="button" onClick={counts.reload}>
          Refresh
        </button>
        <button
          type="button"
          onClick={() => {
            setLayout({ filters: [{ column: "value", op: "ge", value: 1 }] });
          }}
        >
          Filter
        </button>
        <output aria-label="dataset">
          {[counts.status, counts.rows, counts.error, counts.refreshError].join(" · ")}
        </output>
      </div>
    </div>
  );
}

test("keeps its rows, its views and what they do when a reload fails, until one succeeds", async () => {
  const answers = [counted(4), refused, garbage, counted(6)];
  const { container, getByLabelText, getByRole } = await render(
    <ParallaxProvider worker={startWorker}>
      <Page answers={answers} />
    </ParallaxProvider>,
  );
  const dataset = getByLabelText("dataset");
  const grid = getByRole("grid");
  const badges = (): readonly string[] =>
    [...container.querySelectorAll('[data-slot="badge"]')].map((badge) => badge.textContent);
  await expect.element(dataset).toHaveTextContent("loaded · 4 · ·");
  await expect.element(grid).toHaveAttribute("aria-rowcount", "4");
  await expect.poll(() => summaryOf(container)).toMatch(/bins/u);

  await getByRole("button", { name: "Refresh" }).click();
  await expect.element(dataset).toHaveTextContent("loaded · 4 · · The API answered 503");
  await expect.element(grid).toHaveAttribute("aria-rowcount", "4");
  const failed = expect.stringMatching(/^refresh failed at \d{4}-\d{2}-\d{2} /u);
  expect(badges()).toStrictEqual([failed, failed]);
  expect(container.querySelector('[role="alert"]')).toBeNull();

  // The grid's view is still the engine's, and takes changes.
  await getByRole("button", { name: "Filter" }).click();
  await expect.element(grid).toHaveAttribute("aria-rowcount", "3");

  await getByRole("button", { name: "Refresh" }).click();
  await expect.element(dataset).toMatchTextContent(/^loaded · 4 · · counts: /u);
  await expect.element(grid).toHaveAttribute("aria-rowcount", "3");
  expect(badges()).toHaveLength(2);

  await getByRole("button", { name: "Refresh" }).click();
  await expect.element(dataset).toHaveTextContent("loaded · 6 · ·");
  await expect.element(grid).toHaveAttribute("aria-rowcount", "5");
  await expect.poll(badges).toStrictEqual([]);
});

test("fails when its first load does, and shows its rows once a reload brings them", async () => {
  const screen = await render(
    <ParallaxProvider worker={startWorker}>
      <Page answers={[refused, counted(4)]} />
    </ParallaxProvider>,
  );
  const dataset = screen.getByLabelText("dataset");
  await expect.element(dataset).toHaveTextContent("failed · · The API answered 503 ·");
  await screen.getByRole("button", { name: "Refresh" }).click();
  await expect.element(dataset).toHaveTextContent("loaded · 4 · ·");
  await expect.element(screen.getByRole("grid")).toHaveAttribute("aria-rowcount", "4");
});
