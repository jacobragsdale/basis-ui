import { DataType, Decimal, Int64 } from "apache-arrow";
import type { Layout, LayoutMeasure } from "#layout/layout.ts";
import { compare } from "./order.ts";
import type { Key, Numeric, Source } from "./source.ts";
import { group } from "./tree.ts";
import type { Tree, Group } from "./tree.ts";

const precision = 38;
const zero = 0n;
interface ResultColumn {
  readonly name: string;
  readonly title: string;
  readonly split?: string;
  readonly format?: LayoutMeasure["format"] | undefined;
  readonly type: DataType;
  readonly read: (row: number) => Key;
}
interface Metric {
  readonly label: string;
  readonly type: DataType;
  readonly read: (cell: number) => Numeric | null;
}

/** Each input contributes to one leaf. Add children to parents in reverse creation
 * order and derive row totals from splits. A count distinguishes no sum from zero. */
function storage(
  size: number,
  wide: boolean,
): {
  add: (cell: number, value: Numeric, count: number) => void;
  amount: (index: number) => Numeric;
  counts: Uint32Array;
} {
  const counts = new Uint32Array(size);
  const small = new Float64Array(wide ? 0 : size);
  const large: bigint[] = wide ? Array.from({ length: size }, () => zero) : [];
  function add(cell: number, value: Numeric, count: number): void {
    if (!count) {
      return;
    }
    counts[cell] = (counts[cell] ?? 0) + count;
    if (wide) {
      large[cell] = (large[cell] ?? zero) + BigInt(value);
    } else {
      small[cell] = (small[cell] ?? 0) + Number(value);
    }
  }
  function amount(index: number): Numeric {
    return wide ? (large[index] ?? zero) : (small[index] ?? 0);
  }
  return { counts, amount, add };
}
interface Selection {
  tree: Tree;
  rows: Uint32Array;
}
function rollup({ nodes, width }: Tree, { counts, amount, add }: ReturnType<typeof storage>): void {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const start = index * width;
    const parent = (nodes[index]?.parent ?? 0) * width;
    for (let split = width === 1 ? 0 : 1; split < width; split += 1) {
      const cell = start + split;
      const count = counts[cell] ?? 0;
      if (width > 1) {
        add(start, amount(cell), count);
      }
      if (index > 0) {
        add(parent + split, amount(cell), count);
      }
    }
  }
}

function accumulate(
  { tree, rows }: Selection,
  read: (row: number) => Numeric | null,
  wide: boolean,
): Metric["read"] {
  const { leaves, width, splits } = tree;
  const cells = storage(tree.nodes.length * width, wide);
  const { counts, amount, add } = cells;
  for (const row of rows) {
    const value = read(row);
    if (value !== null) {
      add((leaves[row] ?? 0) * width + (splits[row] ?? 0), value, 1);
    }
  }
  rollup(tree, cells);
  return function cellValue(cell: number): Numeric | null {
    return (counts[cell] ?? 0) > 0 ? amount(cell) : null;
  };
}
function sum(source: Source, column: string, selection: Selection): Metric {
  const field = source.column(column);
  const type: unknown = field.field.type;
  if (!DataType.isDecimal(type) && !DataType.isInt(type)) {
    throw new Error("Prototype sums require decimal or integer columns.");
  }
  const { numbers, wide, safeSum } = field.numeric;
  const read = accumulate(
    selection,
    (row) => {
      const value = numbers[row] ?? Number.NaN;
      return Number.isNaN(value) ? (wide.get(row) ?? null) : value;
    },
    !safeSum,
  );
  return {
    label: `sum(${column})`,
    type: new Decimal(DataType.isDecimal(type) ? type.scale : 0, precision),
    read,
  };
}

function metric(
  source: Source,
  measure: LayoutMeasure,
  selection: { tree: Tree; rows: Uint32Array },
): Metric {
  const { aggregate, column } = measure;
  if (measure.unit_column !== null || measure.show_as !== "value") {
    throw new Error("Prototype supports value measures without units.");
  }
  if (aggregate === "count_all" || aggregate === "count") {
    const valid = aggregate === "count_all" ? null : source.column(column).accessor();
    const read = accumulate(selection, (row) => (valid?.(row) === null ? null : 1), false);
    return {
      label: aggregate === "count_all" ? "count(*)" : `count(${column})`,
      type: new Int64(),
      read: (cell) => read(cell) ?? 0,
    };
  }
  if (aggregate !== "sum") {
    throw new Error(`Unsupported prototype aggregate: ${aggregate}`);
  }
  return sum(source, column, selection);
}
function sortGroups({ nodes, width }: Tree, metrics: Metric[], layout: Layout): void {
  const { by, descending } = layout.group_sort;
  const measure = by === "key" ? null : metrics[by.measure];
  if (measure === undefined) {
    throw new Error("Unknown sort measure.");
  }
  function order(left: number, right: number): number {
    if (!measure && !descending) {
      return (nodes[left]?.rank ?? 0) - (nodes[right]?.rank ?? 0);
    }
    const first = nodes[left]?.label ?? null;
    const second = nodes[right]?.label ?? null;
    if (!measure) {
      return compare(first, second, descending);
    }
    return (
      compare(measure.read(left * width), measure.read(right * width), descending) ||
      compare(first, second)
    );
  }
  for (const node of nodes) {
    node.children?.sort(order);
  }
}

interface Pivot {
  readonly nodes: Group[];
  readonly columns: ResultColumn[];
  readonly signature: string;
}

function signature(layout: Layout): string {
  return JSON.stringify({ ...layout, expanded: [], expand_depth: 0 });
}

function measureFormat(layout: Layout, index: number): LayoutMeasure["format"] | undefined {
  const measure = layout.measures[index];
  return (
    measure?.format ??
    (measure?.column === null || measure?.column === undefined
      ? null
      : layout.formats[measure.column])
  );
}
function resultColumns(
  { headings, width }: Tree,
  metrics: Metric[],
  layout: Layout,
): ResultColumn[] {
  const columns: ResultColumn[] = [];
  for (const [index, path] of [...headings, null].entries()) {
    const split = path === null ? 0 : index + 1;
    const total = layout.split_by.length > 0 ? "Total | " : "";
    const name =
      path === null ? total : path.map((value) => `${JSON.stringify(value)} | `).join("");
    const title = path === null ? total : path.map((value) => `${value ?? "(blank)"} | `).join("");
    for (const [position, item] of metrics.entries()) {
      const format = measureFormat(layout, position);
      columns.push({
        format,
        name: name + item.label,
        title: title + (layout.titles[item.label] ?? item.label),
        type: item.type,
        ...(path === null ? {} : { split: JSON.stringify(path) }),
        read: (row) => item.read(row * width + split),
      });
    }
  }
  return columns;
}

function pivot(source: Source, rows: Uint32Array, layout: Layout): Pivot {
  const tree = group(source, rows, layout);
  const { nodes } = tree;
  const metrics = layout.measures.map((measure) => metric(source, measure, { tree, rows }));
  sortGroups(tree, metrics, layout);
  const columns = resultColumns(tree, metrics, layout);
  return { nodes, columns, signature: signature(layout) };
}

export { pivot, signature };
export type { Pivot, ResultColumn };
