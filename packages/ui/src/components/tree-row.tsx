/* One row of a Tree: a treeitem at its level and its place among its siblings, indented by its level, with a chevron
 * on a branch, which turns when it is expanded, and its label. */

import { cn } from "cn";
import { memo } from "react";
import type { CSSProperties, ReactElement } from "react";

import { ChevronRightIcon } from "#vendor/lucide/chevron-right.tsx";

import type { TreeRow } from "./tree-model.ts";

/** How far each level indents a row, in pixels. */
const indentPerLevel = 16;

interface RowProps<TValue extends string> {
  readonly row: TreeRow<TValue>;
  readonly id: string;
  readonly chosen: boolean;
  readonly focused: boolean;
  readonly expanded: boolean;
  readonly choosable: boolean;
  /** Expands or collapses the row; the same function for every row and every render, so a row re-renders only when
   * its own props change, as the focus moves through a tree of hundreds. */
  readonly onToggle: (row: TreeRow<TValue>) => void;
  /** Chooses the row, the same function throughout, as `onToggle` is. */
  readonly onChoose: (row: TreeRow<TValue>) => void;
}

/** A branch's chevron, turned while it is expanded, which expands or collapses it; an empty space on a leaf. */
function Chevron<TValue extends string>({
  row,
  expanded,
  onToggle,
}: Pick<RowProps<TValue>, "row" | "expanded" | "onToggle">): ReactElement {
  return (
    <span
      aria-hidden="true"
      className="flex size-(--control-md-icon) shrink-0 items-center justify-center"
      onClick={(event) => {
        if (row.branch) {
          event.stopPropagation();
          onToggle(row);
        }
      }}
    >
      {row.branch ? (
        <span className={cn("flex", expanded && "rotate-90")}>
          <ChevronRightIcon className="size-(--control-sm-icon)" />
        </span>
      ) : null}
    </span>
  );
}

/** One row: its chevron, if a branch, and its label. A click on the chevron expands or collapses it; on the label, it
 * chooses the row, or expands a branch that cannot be chosen. */
function RowView<TValue extends string>({
  row,
  id,
  chosen,
  focused,
  expanded,
  choosable,
  onToggle,
  onChoose,
}: RowProps<TValue>): ReactElement {
  const indent: CSSProperties & Record<"--tree-indent", string> = {
    "--tree-indent": `${String((row.level - 1) * indentPerLevel)}px`,
  };
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the tree takes the keys for every row, as the tree view pattern asks.
    <li
      id={id}
      role="treeitem"
      aria-level={row.level}
      aria-posinset={row.position}
      aria-setsize={row.siblings}
      aria-expanded={row.branch ? expanded : undefined}
      aria-selected={choosable ? chosen : undefined}
      tabIndex={focused ? 0 : -1}
      data-chosen={chosen}
      style={indent}
      className="flex min-h-target cursor-default items-center gap-1 rounded-md py-1 pr-2 pl-(--tree-indent) text-sm outline-none select-none hover:bg-muted focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring data-[chosen=true]:bg-selection"
      onClick={() => {
        (choosable ? onChoose : onToggle)(row);
      }}
    >
      <Chevron row={row} expanded={expanded} onToggle={onToggle} />
      <span className="truncate">{row.node.label}</span>
    </li>
  );
}

/** A row, rendered again only when its own props change. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo returns the component it is given, typed without its type parameter, which this puts back.
const Row = memo(RowView) as typeof RowView;

export { Row };
