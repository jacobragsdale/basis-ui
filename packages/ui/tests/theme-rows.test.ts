/* Every row a theme sets, the md control's height, which parallax's grid takes for its rows, and each of a table's, is a
 * multiple of 4 CSS pixels, so that it is whole device pixels at the scalings Windows offers the firm's desktops: the
 * grid scrolls by copying its canvas only then. `checkTheme` refuses a row that is not, naming the nearest that is. */

import { describe, expect, test } from "vite-plus/test";

import { checkTheme, themeFileProblems } from "#theme/check.ts";
import { defineTheme } from "#theme/inputs.ts";
import type { ThemeInputs } from "#theme/inputs.ts";
import { defaultTheme, themes } from "#theme/themes/index.ts";

/** The default theme with one density's md control height, a grid's row, and condensed table row changed. */
function rowsOf(density: "compact" | "comfortable", md: number, condensed: number): ThemeInputs {
  const { controls, tableRows } = defaultTheme;
  return defineTheme({
    ...defaultTheme,
    controls: {
      ...controls,
      [density]: { ...controls[density], md: { ...controls[density].md, height: md } },
    },
    tableRows: { ...tableRows, [density]: { ...tableRows[density], condensed } },
  });
}

/** `checkTheme`'s lines for `theme`. */
function messagesOf(theme: ThemeInputs): readonly string[] {
  return checkTheme(theme).map(({ message }) => message);
}

/** Windows' display scalings, which the firm's desktops are set to. */
const scalings = [1, 1.25, 1.5, 1.75] as const;

describe("every row is whole device pixels at Windows' scalings", () => {
  test.each(
    themes.flatMap((theme) =>
      (["compact", "comfortable"] as const).map((density) => ({ density, theme })),
    ),
  )("in the $theme.name theme's $density density", ({ density, theme }) => {
    const rows = [theme.controls[density].md.height, ...Object.values(theme.tableRows[density])];
    for (const height of rows) {
      for (const ratio of scalings) {
        expect(Number.isInteger(height * ratio), `${String(height)} px at ${String(ratio)}`).toBe(
          true,
        );
      }
    }
  });

  test("checkTheme refuses a row that is not a multiple of 4, naming the nearest that is", () => {
    expect(messagesOf(rowsOf("compact", 26, 27))).toStrictEqual([
      "ERROR the default theme's compact md control, which a grid's row takes, is 26 px tall, not whole device pixels at Windows' 125% and 175% scaling, so a grid paints every row again as it scrolls: set controls.compact.md.height to 24 or 28, a multiple of 4.",
      "ERROR the default theme's compact condensed table row is 27 px tall, not whole device pixels at Windows' 125% and 175% scaling: set tableRows.compact.condensed to 28, a multiple of 4.",
    ]);
  });

  test("the fix never goes under the 24-pixel target, and each problem names its density and input", () => {
    expect(checkTheme(rowsOf("comfortable", 30, 22))).toStrictEqual([
      {
        density: "comfortable",
        input: "controls.comfortable.md.height",
        message:
          "ERROR the default theme's comfortable md control, which a grid's row takes, is 30 px tall, not whole device pixels at Windows' 125% and 175% scaling, so a grid paints every row again as it scrolls: set controls.comfortable.md.height to 28 or 32, a multiple of 4.",
        theme: "default",
      },
      {
        density: "comfortable",
        input: "tableRows.comfortable.condensed",
        message:
          "ERROR the default theme's comfortable condensed table row is 22 px tall, not whole device pixels at Windows' 125% and 175% scaling: set tableRows.comfortable.condensed to 24, a multiple of 4.",
        theme: "default",
      },
    ]);
  });

  test("vp check reports a theme file's rows with its colours", () => {
    expect(themeFileProblems("/themes/default.ts", [rowsOf("compact", 25, 24)])).toStrictEqual([
      "ERROR the default theme's compact md control, which a grid's row takes, is 25 px tall, not whole device pixels at Windows' 125% and 175% scaling, so a grid paints every row again as it scrolls: set controls.compact.md.height to 24, a multiple of 4.",
    ]);
  });
});
