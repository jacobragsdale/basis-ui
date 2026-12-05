/* Tree: a hierarchy to choose from, such as books under desks or strategies under funds, on the WAI-ARIA tree view
 * pattern. Its rows are treeitems, each at its level, a branch with a chevron that shows whether it is expanded and the
 * chosen row selected. The focus is one row, the only one Tab reaches: Up and Down move a row, Home and End to the ends,
 * Right expands a branch or moves into it, Left collapses it or moves to its parent, and Enter or Space chooses. */

import { cn } from "cn";
import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactElement } from "react";
import { flushSync } from "react-dom";

import { useControlled } from "./field-state.ts";
import { moveFor, pathTo, visibleRows } from "./tree-model.ts";
import { Row } from "./tree-row.tsx";
import type { TreeMove, TreeNode, TreeRow } from "./tree-model.ts";

interface TreeProps<TValue extends string> {
  /** The tree's roots, each with its children. */
  readonly nodes: readonly TreeNode<TValue>[];
  /** The node chosen, or `null` for none, when the app controls it. */
  readonly value?: TValue | null | undefined;
  /** The node an uncontrolled tree starts with; none unless set. */
  readonly defaultValue?: TValue | null | undefined;
  /** Called with the node's value each time one is chosen. */
  readonly onValueChange?: ((value: TValue) => void) | undefined;
  /** The branches expanded at first; the path to the chosen node unless set. */
  readonly defaultExpanded?: readonly TValue[] | undefined;
  /** Which nodes can be chosen: any, the default, or only leaves, whose branches Enter expands instead. */
  readonly selectable?: "any" | "leaves" | undefined;
  /** The tree's name, such as "Books". */
  readonly "aria-label": string;
  /** The tree's id. */
  readonly id?: string | undefined;
  /** Places the tree, as with `max-h-80`; its look is fixed. */
  readonly className?: string | undefined;
}

/** The branches expanded: at first `defaultExpanded`, or the path to the chosen node; and one changed. */
function useExpanded<TValue extends string>(
  nodes: readonly TreeNode<TValue>[],
  chosen: TValue | null,
  defaultExpanded: readonly TValue[] | undefined,
): readonly [ReadonlySet<TValue>, (value: TValue, open: boolean) => void] {
  const [expanded, setExpanded] = useState<ReadonlySet<TValue>>(
    () =>
      new Set(
        defaultExpanded ??
          (chosen === null
            ? []
            : pathTo(nodes, chosen)
                .slice(0, -1)
                .map((node) => node.value)),
      ),
  );
  const change = (value: TValue, open: boolean): void => {
    setExpanded((before) => {
      const next = new Set(before);
      if (open) {
        next.add(value);
      } else {
        next.delete(value);
      }
      return next;
    });
  };
  return [expanded, change];
}

/** The tree's state: its rows, the branches expanded, and the row the focus is on, the chosen one at first, and the
 * first row whenever the focused one is hidden. */
interface TreeState<TValue extends string> {
  readonly rows: readonly TreeRow<TValue>[];
  readonly expanded: ReadonlySet<TValue>;
  readonly focused: TValue | undefined;
  readonly focus: (value: TValue) => void;
  readonly expand: (value: TValue, open: boolean) => void;
}

function useTreeState<TValue extends string>(
  nodes: readonly TreeNode<TValue>[],
  chosen: TValue | null,
  defaultExpanded: readonly TValue[] | undefined,
): TreeState<TValue> {
  const [expanded, expand] = useExpanded(nodes, chosen, defaultExpanded);
  // The same rows until the nodes or the branches expanded change, so a row's props hold as the focus moves.
  const rows = useMemo(() => visibleRows(nodes, expanded), [nodes, expanded]);
  const [focusedOwn, setFocusedOwn] = useState<TValue | undefined>(chosen ?? undefined);
  const shown = rows.some((row) => row.node.value === focusedOwn);
  return {
    expand,
    expanded,
    focus: setFocusedOwn,
    focused: shown ? focusedOwn : rows[0]?.node.value,
    rows,
  };
}

/** Applies a move: the focus lands on its row at once, or its branch expands or collapses. */
function applyMove<TValue extends string>(
  tree: TreeState<TValue>,
  move: TreeMove<TValue>,
  rowId: (value: TValue) => string,
): void {
  if (move.kind === "focus") {
    flushSync(() => {
      tree.focus(move.value);
    });
    document.querySelector<HTMLElement>(`#${CSS.escape(rowId(move.value))}`)?.focus();
  } else if (move.kind !== "none") {
    tree.expand(move.value, move.kind === "expand");
  }
}

/** What the keys do to the tree: Enter and Space choose the focused row, and the rest move the focus, expand or
 * collapse, as `moveFor` says. */
function useTreeKeys<TValue extends string>(
  tree: TreeState<TValue>,
  {
    choose,
    rowId,
  }: { readonly choose: (row: TreeRow<TValue>) => void; readonly rowId: (value: TValue) => string },
): (event: KeyboardEvent<HTMLUListElement>) => void {
  return (event) => {
    const focusedRow = tree.rows.find((row) => row.node.value === tree.focused);
    if (focusedRow === undefined) {
      return;
    }
    const chooses = event.key === "Enter" || event.key === " ";
    const move = chooses
      ? undefined
      : moveFor(event.key, {
          expanded: tree.expanded,
          focused: focusedRow.node.value,
          rows: tree.rows,
        });
    if (chooses || (move !== undefined && move.kind !== "none")) {
      event.preventDefault();
    }
    if (move === undefined) {
      choose(focusedRow);
    } else {
      applyMove(tree, move, rowId);
    }
  };
}

/** Never the same, so the app hears every choice, the node already chosen too, which closes a TreeSelect. */
function everyChoiceHeard(): boolean {
  return false;
}

/** The node chosen, the app's or the tree's own, and choosing a row: a row that cannot be chosen, a branch where only
 * leaves can, expands or collapses instead. */
function useChoice<TValue extends string>(
  tree: TreeState<TValue>,
  {
    value,
    defaultValue,
    onValueChange,
    selectable,
  }: Pick<TreeProps<TValue>, "value" | "defaultValue" | "onValueChange" | "selectable">,
): {
  readonly chosen: TValue | null;
  readonly canChoose: (row: TreeRow<TValue>) => boolean;
  readonly choose: (row: TreeRow<TValue>) => void;
} {
  const [chosen, change] = useControlled<TValue | null>({
    initial: () => defaultValue ?? null,
    onChange: (next) => {
      if (next !== null) {
        onValueChange?.(next);
      }
    },
    same: everyChoiceHeard,
    value,
  });
  const canChoose = (row: TreeRow<TValue>): boolean => selectable !== "leaves" || !row.branch;
  return {
    canChoose,
    choose: (row) => {
      tree.focus(row.node.value);
      if (canChoose(row)) {
        change(row.node.value);
      } else {
        tree.expand(row.node.value, !tree.expanded.has(row.node.value));
      }
    },
    chosen,
  };
}

/** The latest value, for a function that is made once to read when it runs. */
function useLatest<TValue>(value: TValue): { readonly current: TValue } {
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}

/** What a row's chevron and label do, one function each for every row and every render, reading the tree as it is
 * when they run. */
function useRowActions<TValue extends string>(
  tree: TreeState<TValue>,
  choose: (row: TreeRow<TValue>) => void,
): {
  readonly onToggle: (row: TreeRow<TValue>) => void;
  readonly onChoose: (row: TreeRow<TValue>) => void;
} {
  const latest = useLatest({ choose, tree });
  const onToggle = useCallback(
    (row: TreeRow<TValue>) => {
      const now = latest.current.tree;
      now.expand(row.node.value, !now.expanded.has(row.node.value));
    },
    [latest],
  );
  const onChoose = useCallback(
    (row: TreeRow<TValue>) => {
      latest.current.choose(row);
    },
    [latest],
  );
  return { onChoose, onToggle };
}

/** A tree to choose a node from. Name it with `aria-label`.
 *
 * @use For choosing from a hierarchy, such as a book under its desk or a strategy under its fund. In a form, use
 * TreeSelect; for a flat list, Select or MultiSelect.
 * @see TreeSelect, Select, MultiSelect
 *
 * @example
 * ```tsx
 * import { Tree } from "@basis/ui";
 *
 * const books = [
 *   { label: "Rates", value: "rates", children: [{ label: "Treasuries", value: "ust" }] },
 *   { label: "Credit", value: "credit", children: [{ label: "High yield", value: "hy" }] },
 * ];
 *
 * <Tree aria-label="Books" nodes={books} defaultValue="hy" />;
 * ```
 */
function Tree<TValue extends string>({
  nodes,
  defaultExpanded,
  "aria-label": ariaLabel,
  id,
  className,
  ...choice
}: TreeProps<TValue>): ReactElement {
  const initial = choice.value ?? choice.defaultValue ?? null;
  const tree = useTreeState(nodes, initial, defaultExpanded);
  const { chosen, canChoose, choose } = useChoice(tree, choice);
  const { onChoose, onToggle } = useRowActions(tree, choose);
  const idPrefix = useId();
  const rowId = (rowValue: TValue): string => `${idPrefix}-${rowValue}`;
  return (
    <ul
      id={id}
      role="tree"
      aria-label={ariaLabel}
      data-slot="tree"
      className={cn("flex flex-col gap-px overflow-y-auto", className)}
      onKeyDown={useTreeKeys(tree, { choose, rowId })}
    >
      {tree.rows.map((row) => (
        <Row
          key={row.node.value}
          row={row}
          id={rowId(row.node.value)}
          chosen={row.node.value === chosen}
          focused={row.node.value === tree.focused}
          expanded={tree.expanded.has(row.node.value)}
          choosable={canChoose(row)}
          onToggle={onToggle}
          onChoose={onChoose}
        />
      ))}
    </ul>
  );
}

export { Tree };
export type { TreeProps };
