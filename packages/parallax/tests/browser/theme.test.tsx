/* The theme a canvas draws with, read from `@basis/ui`'s, and read again whenever the page changes it. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { cdp } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { inkOn } from "#chart/ink.ts";
import { useThemeReader } from "#react/use-theme.ts";
import { readTheme } from "#theme/read.ts";
import type { Theme } from "#theme/read.ts";

/** The colour a CSS colour value paints, as `rgb(r, g, b)`, read back off a canvas. */
function painted(value: string): string {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (context === null) {
    throw new Error("No 2D context.");
  }
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data;
  return `rgb(${String(red)}, ${String(green)}, ${String(blue)})`;
}

/** The colour a variable of `@basis/ui`'s theme paints on the page now. */
function themed(variable: string): string {
  return painted(getComputedStyle(document.documentElement).getPropertyValue(variable));
}

/** A canvas in a chart, whose theme the tests read. */
function chartCanvas(wrapper = ""): HTMLCanvasElement {
  const outer = document.createElement("div");
  outer.className = wrapper;
  const chart = document.createElement("div");
  chart.dataset["slot"] = "chart";
  const canvas = document.createElement("canvas");
  chart.append(canvas);
  outer.append(chart);
  document.body.append(outer);
  return canvas;
}

/** Turns Windows' high contrast on, in its white palette or its black one, or off. */
async function highContrast(palette: "black" | "none" | "white"): Promise<void> {
  await cdp().send("Emulation.setEmulatedMedia", {
    features:
      palette === "none"
        ? []
        : [
            { name: "forced-colors", value: "active" },
            { name: "prefers-color-scheme", value: palette === "black" ? "dark" : "light" },
          ],
  });
}

afterEach(async () => {
  document.documentElement.classList.remove("dark");
  delete document.documentElement.dataset["density"];
  await highContrast("none");
});

describe(readTheme, () => {
  test("gives @basis/ui's colours, in light mode and in dark, and in a part of the page that is dark", () => {
    const canvas = chartCanvas();
    const light = readTheme(canvas);
    expect(painted(light.accent)).toBe(themed("--primary"));
    expect(painted(light.colors.series[0] ?? "")).toBe(themed("--chart-1"));
    expect([
      light.colors.series.length,
      light.colors.ramp.length,
      light.colors.negativeRamp.length,
    ]).toStrictEqual([8, 9, 5]);
    const part = readTheme(chartCanvas("dark"));
    document.documentElement.classList.add("dark");
    const dark = readTheme(canvas);
    expect(painted(dark.background)).toBe(themed("--card"));
    expect(dark).not.toStrictEqual(light);
    expect(part).toStrictEqual(dark);
  });

  test("gives lengths in pixels, which follow the page's density", () => {
    const canvas = chartCanvas();
    expect(readTheme(canvas)).toMatchObject({ cellPadding: 13, headerHeight: 36, rowHeight: 32 });
    document.documentElement.dataset["density"] = "comfortable";
    expect(readTheme(canvas)).toMatchObject({ cellPadding: 14, headerHeight: 40, rowHeight: 36 });
  });

  test("gives the small text the line height of text-xs in the DOM", () => {
    const probe = document.createElement("span");
    probe.className = "block text-xs";
    document.body.append(probe);
    const { fontSize, lineHeight } = getComputedStyle(probe);
    const theme = readTheme(chartCanvas());
    expect(`${String(theme.lineHeightSmall)}px`).toBe(lineHeight);
    expect(theme.smallFont.startsWith(`${fontSize} "JetBrains Mono Variable"`)).toBe(true);
  });

  test("gives colours whose contrasting ink can be told, light or dark", () => {
    const { colors, inks } = readTheme(chartCanvas());
    const shades = [...colors.ramp, ...colors.negativeRamp, ...colors.series];
    const chosen = shades.map((color) => inkOn(color, inks));
    const wanted = shades.map((color) => inkOn(painted(color), inks));
    // A colour outside sRGB that is about as far from both inks can go either way, as the browser maps it.
    expect(chosen.filter((ink, index) => ink !== wanted[index]).length).toBeLessThanOrEqual(1);
    expect(new Set(chosen)).toStrictEqual(new Set([inks.dark, inks.light]));
  });

  test.each([
    ["white", "rgb(255, 255, 255)", "rgb(0, 0, 0)"],
    ["black", "rgb(0, 0, 0)", "rgb(255, 255, 255)"],
  ] as const)(
    "takes Windows' colours in high contrast %s, every row's background and the inks included",
    async (palette, canvasColor, textColor) => {
      await highContrast(palette);
      const theme = readTheme(chartCanvas());
      expect(painted(theme.background)).toBe(canvasColor);
      expect(painted(theme.foreground)).toBe(textColor);
      // Text in Windows' colour has to read on every background a cell may have, in the page's light mode too.
      const ink = theme.inks[palette === "white" ? "dark" : "light"];
      expect(painted(ink)).toBe(textColor);
      for (const fill of [theme.stripe, theme.rowHover, theme.selectionBackground]) {
        expect(
          inkOn(painted(fill), { dark: "rgb(0, 0, 0)", light: "rgb(255, 255, 255)" }),
          fill,
        ).toBe(textColor);
      }
    },
  );
});

/** Shows the row height and the background a canvas reads, as a grid's or a chart's effect does. */
function Reading(): ReactNode {
  const read = useThemeReader();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    if (canvas.current !== null) {
      setTheme(read(canvas.current));
    }
  }, [read]);
  return (
    <div data-slot="chart">
      <canvas ref={canvas} />
      <output>{theme === null ? "" : `${String(theme.rowHeight)} ${theme.background}`}</output>
    </div>
  );
}

test("a canvas reads its theme again when the page changes mode, density or Windows' contrast", async () => {
  const screen = await render(<Reading />);
  const shown = screen.getByRole("status");
  const root = document.documentElement;
  const card = (): string => getComputedStyle(root).getPropertyValue("--card");
  await expect.element(shown).toHaveTextContent(`32 ${card()}`);
  root.classList.add("dark");
  await expect.element(shown).toHaveTextContent(`32 ${card()}`);
  root.dataset["density"] = "comfortable";
  await expect.element(shown).toHaveTextContent(`36 ${card()}`);
  await highContrast("black");
  await expect.element(shown).toHaveTextContent("36 Canvas");
});
