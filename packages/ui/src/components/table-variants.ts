/* The classes of Table and its parts, from shadcn's Base UI source (its base-nova style), with a `numeric` variant
 * added, since most of the firm's tables are numbers, and a density and stripes on the table, which its cells and rows
 * read from its `data-density` and `data-striped`, so a table of a thousand rows sets them once. They live apart from
 * table.tsx because a component file exports only components; the package never exports them.
 *
 * A row's height is the theme's for the table's density, in whole pixels, as IBM's Carbon sizes its rows: condensed,
 * default and relaxed, a height each cell holds as its least, with a padding that keeps the text off the rule when the
 * text is taller. The heading row takes the same height. */

import { cva } from "#vendor/cva/cva.ts";

/** A cell's or a heading's height for the table's density. */
const rowHeight =
  "h-(--table-row-default-height) group-data-[density=condensed]/table:h-(--table-row-condensed-height) group-data-[density=relaxed]/table:h-(--table-row-relaxed-height)";

/** A cell's padding: none above and below in a condensed table, whose rows are the text's line and little more. */
const cellPadding = "px-2 py-2 group-data-[density=condensed]/table:py-0";

/** The table. `density` sets its rows' height: `condensed` for a long list read at a glance, `default`, and `relaxed`
 * for a few rows that hold controls. `striped` sets every other body row on the page's background, so a wide row's
 * cells read across, as parallax's grid does. */
const tableVariants = cva("group/table w-full caption-bottom text-sm", {
  variants: {
    density: {
      condensed: "",
      default: "",
      relaxed: "",
    },
    striped: {
      false: "",
      true: "",
    },
  },
  defaultVariants: {
    density: "default",
    striped: false,
  },
});

/** A column heading. `numeric` aligns it right, over the numbers of its column. */
const tableHeadVariants = cva(
  `${rowHeight} px-2 align-middle text-xs font-medium whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0`,
  {
    variants: {
      variant: {
        default: "text-left",
        numeric: "text-right",
        prose: "text-left whitespace-normal",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

/** A cell. `numeric` aligns it right in tabular figures, so the digits of a column line up by place; `prose` wraps
 * multi-word documentation cells and aligns them to the top. */
const tableCellVariants = cva(
  `${rowHeight} ${cellPadding} align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0`,
  {
    variants: {
      variant: {
        default: "",
        numeric: "text-right font-(family-name:--font-num) tabular-nums",
        prose: "align-top whitespace-normal",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

/** A cell's classes, as TableCell's but without its rule for a checkbox inside it, for rows drawn many at a time, as
 * DataTable's are: a selector that looks inside each cell costs every cell of a large table its style, at each change
 * of mode. The checkbox's cell is a variant of its own. */
const tableCellClasses = {
  checkbox: `${rowHeight} ${cellPadding} pr-0 align-middle whitespace-nowrap`,
  default: `${rowHeight} ${cellPadding} align-middle whitespace-nowrap`,
  numeric: `${rowHeight} ${cellPadding} align-middle whitespace-nowrap text-right font-(family-name:--font-num) tabular-nums`,
} as const;

/** A row's classes: a rule under it, every other one on the page's background in a striped table, the muted fill
 * while hovered and the selection's colour while selected. A stripe gives way to the hover, an open menu and the
 * selection by its own `not-` conditions, since its selector would otherwise outweigh theirs. Its hover shows at once, with no fade, since the pointer
 * crosses many rows and each fade is frames a Citrix desktop draws and sends. DataTable's rows take them as they are;
 * TableRow adds the muted fill while a menu in it is open. */
const tableRowClasses =
  "border-b border-edge in-data-[striped=true]:even:not-hover:not-has-aria-expanded:not-data-[state=selected]:bg-background hover:bg-muted data-[state=selected]:bg-selection";

export { tableCellClasses, tableCellVariants, tableHeadVariants, tableRowClasses, tableVariants };
