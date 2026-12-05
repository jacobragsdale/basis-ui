// The lengths `checkTheme` holds: every row's height a multiple of 4 CSS pixels, so that a row is whole device pixels
// at the scalings Windows offers the firm's desktops. A pure function of a theme's inputs, as the colours' checks are.

import type { TableRowName, ThemeInputs } from "./inputs.ts";
import type { Density } from "./preferences.ts";

/** One length a theme fails: its density, the input, and the line to show. */
interface LengthProblem {
  readonly theme: string;
  readonly density: Density;
  /** The input, as its path in the theme's file reads, such as `controls.compact.md.height`. */
  readonly input: string;
  /** One line that starts with `ERROR`, gives the length and what it misses, and ends with the nearest value that
   * passes. */
  readonly message: string;
}

/* A row's height in CSS pixels times the device pixel ratio is whole at 100 %, 125 %, 150 % and 175 % only when the
 * height is a multiple of 4, since 125 % and 175 % are 5/4 and 7/4. Parallax's grid copies its canvas on a scroll only
 * when a row is whole device pixels (parallax/src/grid/paint/scroll.ts), and paints every row again otherwise, which a
 * Citrix desktop, drawing on the CPU, feels on every frame. */
const rowMultiple = 4;

/** WCAG 2.2's target, which no row and no control is shorter than: a row holds a checkbox's 24 pixels. */
const shortest = 24;

const densities: readonly Density[] = ["compact", "comfortable"];
const tableRowNames: readonly TableRowName[] = ["condensed", "default", "relaxed"];

/** The multiple of 4, at least the target, nearest `height`, or both when it lies halfway between two. */
function nearestWhole(height: number): string {
  const below = Math.floor(height / rowMultiple) * rowMultiple;
  const above = below + rowMultiple;
  if (below < shortest) {
    return String(Math.max(above, shortest));
  }
  const [toBelow, toAbove] = [height - below, above - height];
  if (toBelow === toAbove) {
    return `${String(below)} or ${String(above)}`;
  }
  return String(toBelow < toAbove ? below : above);
}

/** One row height a theme sets, with the input it comes from and how a failure names it. */
interface RowHeight {
  readonly density: Density;
  readonly input: string;
  readonly what: string;
  readonly why: string;
  readonly height: number;
}

/** Each row height `theme` sets: the medium control's in each density, which a grid's row takes, then a table's rows. */
function rowHeights(theme: ThemeInputs): readonly RowHeight[] {
  const grids = densities.map((density) => ({
    density,
    height: theme.controls[density].md.height,
    input: `controls.${density}.md.height`,
    what: "md control, which a grid's row takes,",
    why: ", so a grid paints every row again as it scrolls",
  }));
  const tables = densities.flatMap((density) =>
    tableRowNames.map((name) => ({
      density,
      height: theme.tableRows[density][name],
      input: `tableRows.${density}.${name}`,
      what: `${name} table row`,
      why: "",
    })),
  );
  return [...grids, ...tables];
}

/** Every row height of `theme` that is not a multiple of 4 CSS pixels, in each density. An empty list is a pass. */
function checkLengths(theme: ThemeInputs): readonly LengthProblem[] {
  return rowHeights(theme)
    .filter(({ height }) => height % rowMultiple !== 0)
    .map(({ density, height, input, what, why }) => ({
      density,
      input,
      message: `ERROR the ${theme.name} theme's ${density} ${what} is ${String(height)} px tall, not whole device pixels at Windows' 125% and 175% scaling${why}: set ${input} to ${nearestWhole(height)}, a multiple of 4.`,
      theme: theme.name,
    }));
}

export { checkLengths };
export type { LengthProblem };
