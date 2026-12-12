/* A grid in a page without its stylesheet, as in an app's page test that imports none: this file imports no CSS, so
 * none of the grid's classes apply. Its canvas then sat in the scroll whose height it was sized to, and grew on every
 * resize; it now keeps no height and says what is missing. */

import type { ReactNode } from "react";
import { describe, expect, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Grid } from "#grid/grid.tsx";
import { ParallaxProvider } from "#react/provider.tsx";
import { useDataset } from "#react/use-dataset.ts";

import { positionsBytes, startWorker } from "./data.ts";
import { drawn } from "./grid-helpers.tsx";

const unstyled =
  'ERROR The grid is unstyled, as the page has no stylesheet with @basis/ui/analytics\'s classes, so its canvas would size the box it fills: import the app\'s src/styles.css, which imports "@basis/ui/analytics/styles.css" after "@basis/ui/styles.css", where the grid renders, in a page test as in main.tsx.';

/** A page whose container gives the grid the window's width and no height. */
function Page(): ReactNode {
  const positions = useDataset("positions", positionsBytes);
  return (
    <div data-testid="container">
      <Grid dataset={positions} />
    </div>
  );
}

describe("Grid in a page without its stylesheet", () => {
  test("keeps its canvas out of the box it fills, and says the stylesheet is missing", async () => {
    await page.viewport(1000, 720);
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <Page />
      </ParallaxProvider>,
    );
    await expect.element(screen.getByRole("alert")).toHaveTextContent(unstyled);
    const canvas = screen.getByRole("grid").element().querySelector("canvas");
    const container = screen.getByTestId("container").element();
    /** The container's and the canvas's heights once the window is `width` wide and the grid has drawn. */
    const heightsAt = async (width: number): Promise<readonly number[]> => {
      await page.viewport(width, 720);
      await drawn();
      return [
        container.getBoundingClientRect().height,
        canvas?.getBoundingClientRect().height ?? -1,
      ];
    };
    const [containerPx = 0, canvasPx = 0] = await heightsAt(1010);
    // The canvas keeps the one pixel it is drawn at however small its area, and the container the grid's text, laid out
    // as a page without styles lays it; neither grows as the window resizes.
    expect(canvasPx).toBeLessThanOrEqual(1);
    await expect(heightsAt(1020)).resolves.toStrictEqual([containerPx, canvasPx]);
    await expect(heightsAt(1030)).resolves.toStrictEqual([containerPx, canvasPx]);
  });
});
