/* DataTable's state that an app may hold: each part a value, a change that tells the app, and a default for a table
 * that holds its own. The row selection is by row id, kept to the rows the data holds, so a change can tell the app
 * which rows are chosen, and new data, such as a refetch's, keeps the rows it still holds and tells the app again.
 * Each part keeps its identity while it holds the same thing, so TanStack sorts and filters again only on a change. */

import { functionalUpdate } from "@tanstack/react-table";
import type { RowSelectionState, Updater } from "@tanstack/react-table";
import { useEffect, useMemo, useRef, useState } from "react";

import type { DataTableSort } from "./data-table-columns.ts";

/** What hears the selection: the selected rows, in the data's order, and their ids. */
type SelectionListener<TRow> = (rows: readonly TRow[], ids: readonly string[]) => void;

/** The parts of a DataTable's state an app may hold, each with the change that tells it and a default. A sort and the
 * hidden columns name columns by `TColumnId`, the ids the table's columns are written with, which these never widen:
 * `NoInfer` keeps a misspelt id from joining them. */
interface DataTableStateProps<TRow, TColumnId extends string = string> {
  /** The sort, by column `id`, ascending unless `desc` is set, held by the app; the table holds it unless set. */
  readonly sorting?: readonly DataTableSort<NoInfer<TColumnId>>[] | undefined;
  /** The sort it starts with when the table holds it; the data's order unless set. */
  readonly defaultSorting?: readonly DataTableSort<NoInfer<TColumnId>>[] | undefined;
  /** Hears the sort a heading asks for, with `desc` on each column. */
  readonly onSortingChange?:
    | ((sorting: readonly DataTableSort<NoInfer<TColumnId>>[]) => void)
    | undefined;
  /** The text filter's text, held by the app; the table holds it unless set. */
  readonly filter?: string | undefined;
  /** The text the filter starts with when the table holds it; none unless set. */
  readonly defaultFilter?: string | undefined;
  /** Hears the text typed once typing pauses, or at once on Enter. */
  readonly onFilterChange?: ((filter: string) => void) | undefined;
  /** The ids of the columns hidden, held by the app; the table holds them unless set. */
  readonly hiddenColumns?: readonly NoInfer<TColumnId>[] | undefined;
  /** The columns hidden when the table holds them; none unless set. */
  readonly defaultHiddenColumns?: readonly NoInfer<TColumnId>[] | undefined;
  /** Hears the ids of the columns hidden after the columns menu hides or shows one. */
  readonly onHiddenColumnsChange?: ((hidden: readonly NoInfer<TColumnId>[]) => void) | undefined;
  /** The page showing, from 0, held by the app; the table holds it unless set. A page past the last shows the last. */
  readonly page?: number | undefined;
  /** The page it starts on when the table holds it; the first unless set. */
  readonly defaultPage?: number | undefined;
  /** Hears the page a button asks for, and 0 when a new sort or filter goes back to the first. */
  readonly onPageChange?: ((page: number) => void) | undefined;
  /** The ids of the rows selected, held by the app; the table holds them unless set. */
  readonly selectedIds?: readonly string[] | undefined;
  /** The ids selected when the table holds them, among the rows it holds; none unless set. */
  readonly defaultSelectedIds?: readonly string[] | undefined;
  /** Hears the selected rows the filters keep, as the toolbar counts them, in the data's order, and their ids: on each
   * change, and whenever those rows change, as when new data drops one or a filter narrows them. */
  readonly onSelectionChange?: SelectionListener<TRow> | undefined;
}

/** The table's own copy of a part the app may hold, which starts from `initial` again when the app lets go of the
 * part, its value going back to `undefined`: an app that keeps the page in its address as `page || undefined` means
 * the first page by it, not the last page the table held for itself. */
function useOwnCopy<TValue>(
  held: boolean,
  initial: TValue,
): readonly [TValue, (next: TValue) => void] {
  const [own, setOwn] = useState(initial);
  const [wasHeld, setWasHeld] = useState(held);
  if (wasHeld !== held) {
    setWasHeld(held);
    if (!held) {
      setOwn(initial);
      return [initial, setOwn];
    }
  }
  return [own, setOwn];
}

/** A part of the state: the app's value when it holds one, else the table's own from `initial`, which starts again
 * from `initial` whenever the app's value goes back to `undefined`; a change goes to `onChange` either way, and to the
 * table's own value when the app holds none. */
function useControllable<TValue>(
  value: TValue | undefined,
  initial: TValue,
  onChange: ((next: TValue) => void) | undefined,
): readonly [TValue, (next: TValue) => void] {
  const [own, setOwn] = useOwnCopy(value !== undefined, initial);
  const set = (next: TValue): void => {
    if (value === undefined) {
      setOwn(next);
    }
    onChange?.(next);
  };
  return [value ?? own, set];
}

/** The column of `columns` whose id is `id`, if one is: every id TanStack hands back is one, since it has only those
 * columns, and this tells TypeScript so. */
function columnOf<TColumnId extends string>(
  columns: readonly { readonly id: TColumnId }[],
  id: string,
): { readonly id: TColumnId } | undefined {
  return columns.find((column) => column.id === id);
}

/** TanStack's sort, by the columns' ids. */
function sortsIn<TColumnId extends string>(
  sorting: readonly { readonly id: string; readonly desc: boolean }[],
  columns: readonly { readonly id: TColumnId }[],
): DataTableSort<TColumnId>[] {
  return sorting.flatMap(({ id, desc }) => {
    const column = columnOf(columns, id);
    return column === undefined ? [] : [{ desc, id: column.id }];
  });
}

/** The ids of the columns TanStack's visibility hides, in its order. */
function hiddenIn<TColumnId extends string>(
  visibility: Readonly<Record<string, boolean>>,
  columns: readonly { readonly id: TColumnId }[],
): TColumnId[] {
  return Object.entries(visibility).flatMap(([id, visible]) => {
    const column = visible ? undefined : columnOf(columns, id);
    return column === undefined ? [] : [column.id];
  });
}

/** The selection of no row, one object for every table, so a table with nothing selected keeps one selection from
 * render to render. */
const emptySelection: RowSelectionState = {};

/** Whether the selection chooses any row. */
function choosesAny(selection: Readonly<Record<string, boolean>>): boolean {
  for (const id in selection) {
    if (selection[id] === true) {
      return true;
    }
  }
  return false;
}

/** The ids as TanStack's selection. */
function selectionOf(ids: readonly string[]): RowSelectionState {
  return ids.length === 0 ? emptySelection : Object.fromEntries(ids.map((id) => [id, true]));
}

/** The selection, keeping only the chosen rows whose ids `ids` holds: the empty selection itself when none is
 * chosen. */
function keptSelection(selection: RowSelectionState, ids: ReadonlySet<string>): RowSelectionState {
  if (!choosesAny(selection)) {
    return emptySelection;
  }
  return Object.fromEntries(
    Object.entries(selection).filter(([id, chosen]) => chosen && ids.has(id)),
  );
}

/** The rows the selection holds, in the data's order. */
function selectedIn<TRow>(
  data: readonly TRow[],
  selection: RowSelectionState,
  getRowId: (row: TRow) => string,
): TRow[] {
  return data.filter((row) => selection[getRowId(row)] === true);
}

/** Whether two lists hold the same rows, in the same order. */
function sameRows<TRow>(left: readonly TRow[], right: readonly TRow[]): boolean {
  return left.length === right.length && left.every((row, index) => row === right[index]);
}

const noIds: readonly string[] = [];
const noRows: readonly never[] = [];

/** The selection as TanStack takes it, the change TanStack sends it, and how the app hears of the rows it holds. */
interface RowSelection<TRow = unknown> {
  readonly rowSelection: RowSelectionState;
  readonly change: (updater: Updater<RowSelectionState>) => void;
  /** Tells the app of `rows`, remembering them as the rows it last heard of. */
  readonly report: (rows: readonly TRow[]) => void;
  /** The rows the app last heard of, or `null` before it hears of any, whose selection it set itself. */
  readonly heardRef: { current: readonly TRow[] | null };
}

/** The rows the app hears of: those selected that the filters keep, as the toolbar counts them, in the data's order. */
function reportedRows<TRow>(
  data: readonly TRow[],
  selection: RowSelectionState,
  {
    getRowId,
    kept,
  }: { readonly getRowId: (row: TRow) => string; readonly kept: () => ReadonlySet<string> },
): readonly TRow[] {
  if (!choosesAny(selection)) {
    return noRows;
  }
  const shown = kept();
  return selectedIn(data, selection, getRowId).filter((row) => shown.has(getRowId(row)));
}

/** The row selection, by id, kept to the rows `data` holds: the app's ids when it holds them, and the defaults again
 * when it lets go of them. Each change tells the app of the selected rows the filters keep, and their ids, as the
 * toolbar counts them; `useSelectionReport` tells it again whenever those rows change. The selection stays one object
 * while the data, its ids and the choice do. */
function useRowSelection<TRow>(
  data: readonly TRow[],
  {
    getRowId,
    kept,
  }: { readonly getRowId: (row: TRow) => string; readonly kept: () => ReadonlySet<string> },
  {
    selectedIds,
    defaultSelectedIds,
    onSelectionChange,
  }: Pick<DataTableStateProps<TRow>, "selectedIds" | "defaultSelectedIds" | "onSelectionChange">,
): RowSelection<TRow> {
  const [own, setOwn] = useOwnCopy(
    selectedIds !== undefined,
    selectionOf(defaultSelectedIds ?? noIds),
  );
  const chosen = selectedIds === undefined ? own : selectionOf(selectedIds);
  const dataIds = useMemo(() => new Set(data.map((row) => getRowId(row))), [data, getRowId]);
  const rowSelection = useMemo(() => keptSelection(chosen, dataIds), [chosen, dataIds]);
  const heardRef = useRef<readonly TRow[] | null>(null);
  const report = (rows: readonly TRow[]): void => {
    heardRef.current = rows;
    onSelectionChange?.(
      rows,
      rows.map((row) => getRowId(row)),
    );
  };
  return {
    change: (updater) => {
      const next = functionalUpdate(updater, rowSelection);
      if (selectedIds === undefined) {
        setOwn(next);
      }
      report(reportedRows(data, next, { getRowId, kept }));
    },
    heardRef,
    report,
    rowSelection,
  };
}

/** Tells the app again of the selected rows the filters keep whenever they differ from those it last heard of, as when
 * new data drops one or a filter narrows them, `keptRows` being the rows the filters keep; data made afresh each render
 * from the same rows tells it nothing. Without a listener nothing runs. */
function useSelectionReport<TRow>(
  { heardRef, report, rowSelection }: RowSelection<TRow>,
  {
    data,
    getRowId,
    keptRows,
    listening,
  }: {
    readonly data: readonly TRow[];
    readonly getRowId: (row: TRow) => string;
    readonly keptRows: readonly { readonly id: string }[];
    readonly listening: boolean;
  },
): void {
  useEffect(() => {
    if (!listening) {
      heardRef.current = null;
      return;
    }
    const kept = (): ReadonlySet<string> => new Set(keptRows.map((row) => row.id));
    const rows = reportedRows(data, rowSelection, { getRowId, kept });
    if (heardRef.current === null) {
      heardRef.current = rows;
    } else if (!sameRows(rows, heardRef.current)) {
      report(rows);
    }
  }, [data, getRowId, heardRef, keptRows, listening, report, rowSelection]);
}

export { choosesAny, hiddenIn, sortsIn, useControllable, useRowSelection, useSelectionReport };
export type { DataTableStateProps, RowSelection, SelectionListener };
