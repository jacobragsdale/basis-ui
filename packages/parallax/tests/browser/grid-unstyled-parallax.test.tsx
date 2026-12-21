/* A grid in a page with `@basis/ui`'s stylesheet but not `@basis/parallax`'s: `@basis/ui`'s classes place the grid's
 * scroll, as its own components use the same ones, but parallax's stylesheet is missing. */

import "@basis/ui/styles.css";

import type { ReactNode } from "react";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { Grid } from "#grid/grid.tsx";
import { ParallaxProvider } from "#react/provider.tsx";
import { useDataset } from "#react/use-dataset.ts";

import { positionsBytes, startWorker } from "./data.ts";

/** A page with a grid in a box of its own height. */
function Page(): ReactNode {
  const positions = useDataset("positions", positionsBytes);
  return (
    <div className="relative h-96">
      <Grid dataset={positions} />
    </div>
  );
}

describe("Grid in a page with @basis/ui's stylesheet alone", () => {
  test("says parallax's stylesheet is missing, though its scroll is placed", async () => {
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <Page />
      </ParallaxProvider>,
    );
    await expect.element(screen.getByRole("alert")).toMatchTextContent(/The grid is unstyled/u);
    expect(getComputedStyle(screen.getByRole("grid").element()).position).toBe("absolute");
  });
});
