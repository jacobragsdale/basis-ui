import { Bool, Int32 } from "apache-arrow";
import type { Layout } from "#layout/layout.ts";
import type { GridWindow } from "#proto/parallax_pb.ts";
import { pivot, signature } from "./aggregate.ts";
import type { Pivot, ResultColumn } from "./aggregate.ts";
import { titleOf, writeColumn } from "./display.ts";
import { Batch } from "./ipc.ts";
import { flatColumns } from "./query.ts";
import type { Query } from "./query.ts";
import { visible } from "./tree.ts";
import type { Group } from "./tree.ts";

const zero = 0n;
const maxFetch = 1_000_000;
interface View {
  readonly layout: Layout;
  readonly grouped: Pivot | null;
  readonly columns: ResultColumn[];
  readonly order: Uint32Array | number[];
  readonly opened: Set<number>;
  readonly query: Query;
}
function validate(layout: Layout): void {
  if (
    layout.chart ||
    layout.detail ||
    layout.having.length > 0 ||
    layout.top_n ||
    layout.totals.length > 0 ||
    Object.keys(layout.orders ?? {}).length > 0 ||
    Object.keys(layout.cells ?? {}).length > 0 ||
    Object.keys(layout.rules ?? {}).length > 0
  ) {
    throw new Error("Prototype supports flat tables and basic pivots only.");
  }
  if (layout.measures.length === 0 && (layout.group_by.length > 0 || layout.split_by.length > 0)) {
    throw new Error("A prototype pivot requires measures.");
  }
  if (
    layout.measures.length > 0 &&
    (layout.sort.length > 0 || layout.pinned.length > 0 || layout.columns.length > 0)
  ) {
    throw new Error("A prototype pivot cannot use flat columns or sorts.");
  }
}

function viewOf(query: Query, layout: Layout, previous?: View): View {
  validate(layout);
  if (layout.measures.length > 0) {
    const cached = previous?.grouped;
    const grouped =
      cached && previous.query === query && cached.signature === signature(layout)
        ? cached
        : pivot(query.source, query.rows(layout), layout);
    return { query, layout, grouped, columns: grouped.columns, ...visible(grouped.nodes, layout) };
  }
  const columns = flatColumns(query.source, layout).map((name): ResultColumn => {
    const column = query.source.column(name);
    const { type } = column;
    const format = layout.formats[name];
    const title = titleOf(name, type, {
      title: layout.titles[name],
      zone: format?.zone ?? "America/New_York",
    });
    return { name, type, title, format, read: column.read };
  });
  return { query, layout, columns, order: query.rows(layout), grouped: null, opened: new Set() };
}

function kind(node: Group): string {
  if (node.depth === 0) {
    return "total";
  }
  return node.children ? "group" : "leaf";
}
function writeKeys(batch: Batch, view: View, nodes: Group[]): void {
  for (const [level, name] of view.layout.group_by.entries()) {
    const { read } = view.query.source.column(name);
    batch.add(
      name,
      nodes.map((node) => (level < node.depth ? read(node.row) : null)),
      { role: "group", metadata: { "parallax.level": String(level) } },
    );
  }
}

function writeTree(batch: Batch, view: View, rows: number[]): void {
  const { grouped, opened } = view;
  if (!grouped) {
    return;
  }
  const nodes = rows.map((row): Group => {
    const node = grouped.nodes[row];
    if (!node) {
      throw new Error("Unknown group.");
    }
    return node;
  });
  batch.add(
    "__depth",
    nodes.map((node) => node.depth),
    { role: "depth", type: new Int32() },
  );
  batch.add(
    "__kind",
    nodes.map((node) => kind(node)),
    { role: "kind" },
  );
  batch.add(
    "__label",
    nodes.map((node) => node.label ?? "(blank)"),
    { role: "label" },
  );
  batch.add(
    "__expanded",
    rows.map((row, index) => (row && nodes[index]?.children ? opened.has(row) : null)),
    { role: "expanded", type: new Bool() },
  );
  writeKeys(batch, view, nodes);
}
type Window = Pick<GridWindow, "firstRow" | "firstColumn" | "rowCount" | "columnCount">;
interface WindowData {
  readonly batch: Uint8Array;
  readonly firstRow: bigint;
  readonly firstColumn: number;
  readonly totalColumns: number;
  readonly totalRows: bigint;
}
function encode(view: View, columns: ResultColumn[], rows: number[]): Uint8Array {
  const batch = new Batch();
  writeTree(batch, view, rows);
  if (!view.grouped && columns.length === 0) {
    batch.add("__seq", rows, { role: "seq", type: new Int32() });
  }
  for (const [index, column] of columns.entries()) {
    writeColumn(batch, column, { index, rows });
  }
  return batch.bytes(rows.length);
}

function frame(view: View, viewport: Window, fetch = false): WindowData {
  const { firstColumn, columnCount, rowCount } = viewport;
  const totalRows = BigInt(view.order.length);
  const firstRow = !fetch && viewport.firstRow >= totalRows ? zero : viewport.firstRow;
  const columns = view.columns.slice(firstColumn, firstColumn + columnCount);
  const count = Math.max(0, Math.min(Number(rowCount), view.order.length - Number(firstRow)));
  if (count * Math.max(1, columns.length) > maxFetch) {
    throw new Error("Too many cells in the requested window.");
  }
  const rows = Array.from(
    { length: count },
    (_entry, index) => view.order[Number(firstRow) + index] ?? 0,
  );
  return {
    batch: encode(view, columns, rows),
    firstColumn,
    firstRow,
    totalRows,
    totalColumns: view.columns.length,
  };
}
export { frame, viewOf };
export type { View, Window };
