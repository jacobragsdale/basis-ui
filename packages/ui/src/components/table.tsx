/* Table and its parts, from shadcn's Base UI source (its base-nova style): a small DOM table for a few rows, such as a
 * card's top positions. Large or live data goes in parallax's grid. The changes: TableHead and TableCell take
 * `variant="numeric"`, right-aligned in tabular figures; TableHead can sort its column and TableRow be chosen, with the
 * order and the choice held by the page; a selected row takes the theme's `selection` colour rather than `muted`; the
 * heading row sits on a muted band ruled off in the border's colour; and the table takes a `density`, which sets its
 * rows' height, and `striped`. */

import { mergeProps } from "@base-ui/react/merge-props";
import { cn } from "cn";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import type { ComponentProps, KeyboardEvent, MouseEvent, ReactElement, ReactNode } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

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

/** A row's classes: a rule under it, every other one on the page's background in a striped table, the muted fill
 * while hovered and the selection's colour while selected. */
const tableRowClasses =
  "border-b border-edge in-data-[striped=true]:even:not-hover:not-has-aria-expanded:not-data-[state=selected]:bg-background hover:bg-muted data-[state=selected]:bg-selection";

/** The order a column's rows are in, as `aria-sort` names it. */
type SortDirection = "ascending" | "descending";

/** TableHead's props. */
interface TableHeadProps extends ComponentProps<"th">, VariantProps<typeof tableHeadVariants> {
  /** The order the rows are in, when they are sorted by this column. */
  readonly sorted?: SortDirection | undefined;
  /** Makes the heading a button that sorts by its column, called with the order a press asks for: ascending first, then
   * the other one each time. The page sorts its rows and sets `sorted`. */
  readonly onSort?: ((direction: SortDirection) => void) | undefined;
}

/** TableRow's props. */
interface TableRowProps extends Omit<ComponentProps<"tr">, "onSelect"> {
  /** Whether the row is the one chosen, in the theme's `selection` colour. */
  readonly selected?: boolean | undefined;
  /** Lets the user choose the row, with a click, or with Enter or Space while it has the focus, which the arrow keys,
   * Home and End move between such rows. A click on a link, a button or a field in the row is left to it. */
  readonly onSelect?: (() => void) | undefined;
}

/** A table in a container that scrolls sideways when the table is wider than its place. `density` sets its rows'
 * height, and `striped` sets every other row on the page's background.
 *
 * @use For a table drawn by hand, of up to a few hundred rows. A heading with `onSort` sorts its column, and a row with
 * `onSelect` can be chosen; the page holds the order and the choice. For thousands of rows or a pivot, parallax's Grid.
 * @see Grid, Num, Money, RelativeTime
 *
 * @example
 * ```tsx
 * import { Money, Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@basis/ui";
 *
 * // const [order, setOrder] = useState<SortDirection>("descending");
 * // const [chosen, setChosen] = useState<string>();
 * <Table>
 *   <TableCaption>Largest positions</TableCaption>
 *   <TableHeader>
 *     <TableRow>
 *       <TableHead>CUSIP</TableHead>
 *       <TableHead variant="numeric" sorted={order} onSort={setOrder}>
 *         Market value
 *       </TableHead>
 *     </TableRow>
 *   </TableHeader>
 *   <TableBody>
 *     {positions.map(({ cusip, value }) => (
 *       <TableRow key={cusip} selected={cusip === chosen} onSelect={() => setChosen(cusip)}>
 *         <TableCell>{cusip}</TableCell>
 *         <TableCell variant="numeric">
 *           <Money value={value} />
 *         </TableCell>
 *       </TableRow>
 *     ))}
 *   </TableBody>
 * </Table>;
 * ```
 */
function Table({
  className,
  density = "default",
  scroll = true,
  striped = false,
  ...props
}: ComponentProps<"table"> &
  VariantProps<typeof tableVariants> & {
    /** Whether Table wraps the table in a horizontally scrolling container; true by default. Pass false when a parent
     * figure already owns keyboard scrolling. */
    readonly scroll?: boolean | undefined;
  }): ReactElement {
  return (
    <div data-slot="table-container" className={cn("relative w-full", scroll && "overflow-x-auto")}>
      <table
        data-slot="table"
        data-density={density ?? "default"}
        data-striped={striped === true ? "true" : undefined}
        className={cn(tableVariants({ density, striped }), className)}
        {...props}
      />
    </div>
  );
}

/** The table's header row group, holding its `TableHead` cells, on a muted band ruled off from the rows. */
function TableHeader({ className, ...props }: ComponentProps<"thead">): ReactElement {
  return (
    <thead
      data-slot="table-header"
      className={cn("bg-muted [&_tr]:border-b [&_tr]:border-border", className)}
      {...props}
    />
  );
}

/** The table's rows. */
function TableBody({ className, ...props }: ComponentProps<"tbody">): ReactElement {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  );
}

/** The totals row or rows, on a muted band below the body. */
function TableFooter({ className, ...props }: ComponentProps<"tfoot">): ReactElement {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t border-border bg-muted font-semibold [&>tr]:last:border-b-0",
        className,
      )}
      {...props}
    />
  );
}

/** Whether an event is the row's own to act on: not one from a control in the row, which acts on it itself, nor one that
 * React passes up from a menu or a dialog the row opened, which is elsewhere in the page. */
function isRowsOwn({ currentTarget, target }: MouseEvent<HTMLTableRowElement>): boolean {
  return (
    target instanceof Element &&
    target.closest("a,button,input,label,select,textarea,[tabindex]") === currentTarget
  );
}

/** The table's row that `key` moves the focus to from `row`, among those the user can choose. */
function rowAfter(row: HTMLTableRowElement, key: string): HTMLTableRowElement | undefined {
  const rows = [
    ...(row.closest("table")?.querySelectorAll<HTMLTableRowElement>("tr[tabindex]") ?? []),
  ];
  const at = rows.indexOf(row);
  const places: Readonly<Record<string, number>> = {
    ArrowDown: Math.min(at + 1, rows.length - 1),
    ArrowUp: Math.max(at - 1, 0),
    End: rows.length - 1,
    Home: 0,
  };
  return rows[places[key] ?? -1];
}

/** What makes a row one the user can choose. */
function selectProps(onSelect: () => void): ComponentProps<"tr"> {
  return {
    onClick: (event) => {
      if (isRowsOwn(event)) {
        onSelect();
      }
    },
    onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
      if (event.target !== event.currentTarget) {
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onSelect();
      }
      const next = rowAfter(event.currentTarget, event.key);
      if (next !== undefined) {
        event.preventDefault();
        next.focus();
      }
    },
    tabIndex: 0,
  };
}

/** A row; `selected` marks the one chosen, and `onSelect` lets the user choose it. Its hover shows at once, with no
 * fade, since the pointer crosses many rows and each fade is frames a Citrix desktop draws and sends; in a striped
 * table every other row of the body sits on the page's background. */
function TableRow({ className, onSelect, selected, ...props }: TableRowProps): ReactElement {
  return (
    <tr
      data-slot="table-row"
      data-state={selected === true ? "selected" : undefined}
      aria-selected={selected}
      className={cn(
        tableRowClasses,
        "has-aria-expanded:bg-muted",
        onSelect !== undefined &&
          "outline-none focus-visible:outline-solid focus-visible:outline focus-visible:-outline-offset-(--focus-width) focus-visible:outline-ring",
        className,
      )}
      {...mergeProps<"tr">(onSelect === undefined ? {} : selectProps(onSelect), props)}
    />
  );
}

/** A heading's button: its label, then an arrow for the order the rows are in, or, while the pointer is on it, the one a
 * press asks for. The arrow keeps its place while hidden, so no column's width moves. */
function SortButton({
  children,
  numeric,
  onSort,
  sorted,
}: {
  readonly children: ReactNode;
  readonly numeric: boolean;
  readonly onSort: (direction: SortDirection) => void;
  readonly sorted: SortDirection | undefined;
}): ReactElement {
  const Arrow = sorted === "descending" ? ArrowDownIcon : ArrowUpIcon;
  return (
    <button
      type="button"
      className={cn(
        "group/sort inline-flex min-h-target items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:outline-solid focus-visible:outline focus-visible:outline-ring",
        numeric && "flex-row-reverse",
        sorted !== undefined && "text-foreground",
      )}
      onClick={() => {
        onSort(sorted === "ascending" ? "descending" : "ascending");
      }}
    >
      {children}
      <Arrow
        aria-hidden="true"
        className={cn(
          "size-3",
          sorted === undefined &&
            "invisible group-hover/sort:visible group-focus-visible/sort:visible",
        )}
      />
    </button>
  );
}

/** A column heading; `variant="numeric"` for a column of numbers, and `onSort` for one the user can sort by. */
function TableHead({
  children,
  className,
  onSort,
  sorted,
  variant = "default",
  ...props
}: TableHeadProps): ReactElement {
  return (
    <th
      data-slot="table-head"
      data-variant={variant}
      aria-sort={sorted ?? (onSort === undefined ? undefined : "none")}
      className={cn(tableHeadVariants({ variant }), className)}
      {...props}
    >
      {onSort === undefined ? (
        children
      ) : (
        <SortButton numeric={variant === "numeric"} onSort={onSort} sorted={sorted}>
          {children}
        </SortButton>
      )}
    </th>
  );
}

/** A cell; `variant="numeric"` for a number, so the column's digits line up. */
function TableCell({
  className,
  variant = "default",
  ...props
}: ComponentProps<"td"> & VariantProps<typeof tableCellVariants>): ReactElement {
  return (
    <td
      data-slot="table-cell"
      data-variant={variant}
      className={cn(tableCellVariants({ variant }), className)}
      {...props}
    />
  );
}

/** The table's caption, which names it for screen readers. */
function TableCaption({ className, ...props }: ComponentProps<"caption">): ReactElement {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow };
export type { SortDirection, TableHeadProps, TableRowProps };
