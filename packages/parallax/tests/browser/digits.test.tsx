import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { Num, Table, TableBody, TableCell, TableRow } from "@basis/ui";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { TextWidths } from "#grid/paint/text.ts";
import { readTheme } from "#theme/read.ts";
import type { Theme } from "#theme/read.ts";

const ones = "1111111111";
const zeros = "0000000000";

/** An element that reads its theme as a grid's canvas does. */
function gridHost(): HTMLElement {
  const host = document.createElement("div");
  host.dataset["slot"] = "grid";
  document.body.append(host);
  return host;
}

/** The theme, read once its fonts have loaded. */
async function loadedTheme(): Promise<Theme> {
  const theme = readTheme(gridHost());
  await document.fonts.load(theme.font, "0123456789");
  await document.fonts.load(theme.smallFont, "0123456789");
  return theme;
}

/* The test below finds Inter's file among the page's resource timings. `@basis/ui` is served as one module for each of
 * its own, a few hundred requests in a test run, past the browser's buffer of 250 entries, which drops what comes after
 * it: so the buffer is widened before the fonts load. */
const resourceEntries = 10_000;
performance.setResourceTimingBufferSize(resourceEntries);

/** A face of a file the page has loaded, under a name nothing has asked for, added to the page's fonts. */
function unrequestedFace(): FontFace {
  const file = performance
    .getEntriesByType("resource")
    .find((entry) => entry.name.endsWith(".woff2"))?.name;
  const face = new FontFace("Unrequested Face", `url(${String(file)})`);
  document.fonts.add(face);
  return face;
}

/** The widths of `texts` on a canvas, in `font`. */
function widths(font: string, ...texts: readonly string[]): readonly number[] {
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) {
    throw new Error("No 2D context.");
  }
  context.font = font;
  return texts.map((text) => context.measureText(text).width);
}

/** The width of `text` as the grid measures and draws it, in its font and letter spacing. */
function gridWidth(theme: Theme, text: string): number {
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) {
    throw new Error("No 2D context.");
  }
  const pen = new TextWidths();
  pen.track(theme.tracking);
  pen.use(context, theme.font);
  return pen.measure(context, text);
}

describe("digits on the canvas", () => {
  test("are tabular in the grid's and the pivot's font, so a column of numbers lines up", async () => {
    const theme = await loadedTheme();
    const [one = 0, zero = 0] = widths(theme.font, ones, zeros);
    expect(one).toBeGreaterThan(0);
    expect(one).toBe(zero);
    // A group's row and the totals draw in a heavier weight of the same face.
    const [strongOne, strongZero] = widths(theme.strongFont, ones, zeros);
    expect(strongOne).toBe(strongZero);
  });

  test("are tabular in the axes' font", async () => {
    const theme = await loadedTheme();
    const [one, zero] = widths(theme.smallFont, ones, zeros);
    expect(one).toBe(zero);
  });

  test("are as wide as the DOM's numbers in a table, at the same size", async () => {
    const theme = await loadedTheme();
    const screen = await render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell variant="numeric">
              <Num value={1_111_111_111} decimals={0} thousands={false} />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const shown = screen.container.querySelector("[data-slot=num]");
    if (shown === null) {
      throw new Error("No number shown.");
    }
    expect(shown.textContent).toBe(ones);
    expect(theme.font.startsWith(`${getComputedStyle(shown).fontSize} `)).toBe(true);
    // The DOM's text-sm has a letter spacing, which the grid's text takes too: ten digits in it are 0.83 px narrower
    // than without it. A width in the DOM is a whole number of layout units, 1/64 px.
    expect(getComputedStyle(shown).letterSpacing).not.toBe("normal");
    expect(shown.getBoundingClientRect().width).toBeCloseTo(gridWidth(theme, ones), 1);
  });

  test("counts as loading until its face has arrived, which reading the theme sets off", async () => {
    const host = gridHost();
    const face = unrequestedFace();
    try {
      host.style.setProperty("--font-num", '"Unrequested Face"');
      expect(face.status).toBe("unloaded");
      expect(readTheme(host).fontLoaded).toBe(false);
      // Nothing else asked for the face: the read did.
      expect(face.status).toBe("loading");
      await expect.poll(() => readTheme(host).fontLoaded).toBe(true);
    } finally {
      document.fonts.delete(face);
    }
  });
});
