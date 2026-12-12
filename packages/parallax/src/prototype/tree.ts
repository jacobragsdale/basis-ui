import type { Layout } from "#layout/layout.ts";
import { compare, labelRanks } from "./order.ts";
import type { Dictionary, Source } from "./source.ts";

const maxGroups = 300_000;
const maxColumns = 1000;
const maxCells = 4_000_000;
const maxDepth = 12;

interface Group {
  readonly rank: number;
  readonly parent: number;
  readonly row: number;
  readonly depth: number;
  readonly label: string | null;
  children: number[] | null;
}

interface Tree {
  readonly nodes: Group[];
  readonly leaves: Uint32Array;
  readonly splits: Uint32Array;
  readonly headings: readonly (readonly (string | null)[])[];
  readonly width: number;
}

/** A parent id and one dictionary id are each bounded by the row/group caps.
 * Their product fits exactly even when a whole path's product would not. */
function append(
  nodes: Group[],
  parent: number,
  entry: { rank: number; row: number; label: string | null },
): number {
  const child = nodes.length;
  if (child >= maxGroups) {
    throw new Error("Too many groups for the prototype.");
  }
  const above = nodes[parent];
  if (!above) {
    throw new Error("Missing parent group.");
  }
  above.children ??= [];
  above.children.push(child);
  nodes.push({ parent, ...entry, depth: above.depth + 1, children: null });
  return child;
}
function descend(
  { nodes, parents }: { nodes: Group[]; parents: Uint32Array },
  rows: Uint32Array,
  { ids, labels, ranks }: Dictionary & { ranks: Uint32Array },
): void {
  const keys = new Map<number, number>();

  for (const row of rows) {
    const parent = parents[row] ?? 0;
    const code = ids[row] ?? 0;
    const key = parent * labels.length + code;
    let child = keys.get(key);
    if (child === undefined) {
      child = append(nodes, parent, { rank: ranks[code] ?? 0, row, label: labels[code] ?? null });
      keys.set(key, child);
    }
    parents[row] = child;
  }
}

function hierarchy(
  source: Source,
  rows: Uint32Array,
  names: string[],
): { nodes: Group[]; leaves: Uint32Array } {
  if (names.length > maxDepth) {
    throw new Error("Too many pivot levels.");
  }
  const leaves = new Uint32Array(source.table.numRows);
  const nodes: Group[] = [{ rank: 0, parent: 0, row: 0, depth: 0, label: "Total", children: null }];
  for (const name of names) {
    const { dictionary } = source.column(name);
    descend({ nodes, parents: leaves }, rows, {
      ...dictionary,
      ranks: labelRanks(dictionary.labels),
    });
  }
  return { nodes, leaves };
}

function splitKeys(
  source: Source,
  rows: Uint32Array,
  layout: Layout,
): Pick<Tree, "headings" | "splits"> {
  if (layout.split_by.length === 0) {
    return { headings: [], splits: new Uint32Array() };
  }
  const { nodes, leaves } = hierarchy(source, rows, layout.split_by);
  const headings: (string | null)[][] = [];
  const positions = new Uint32Array(nodes.length);
  function record(index: number, path: (string | null)[]): void {
    if (index === 0) {
      return;
    }
    headings.push(path);
    positions[index] = headings.length;
    if ((headings.length + 1) * layout.measures.length > maxColumns) {
      throw new Error("Too many split columns.");
    }
  }
  function visit(index: number, path: (string | null)[]): void {
    const children = nodes[index]?.children;
    if (!children) {
      record(index, path);
      return;
    }
    children.sort((left, right) =>
      compare(nodes[left]?.label ?? null, nodes[right]?.label ?? null),
    );
    for (const child of children) {
      visit(child, [...path, nodes[child]?.label ?? null]);
    }
  }
  visit(0, []);
  const splits = leaves.map((index) => positions[index] ?? 0);
  return { headings, splits };
}

function group(source: Source, rows: Uint32Array, layout: Layout): Tree {
  const { headings, splits } = splitKeys(source, rows, layout);
  const { nodes, leaves } = hierarchy(source, rows, layout.group_by);
  const width = headings.length + 1;
  if (
    width * layout.measures.length > maxColumns ||
    width * nodes.length * layout.measures.length > maxCells
  ) {
    throw new Error("Too many pivot cells for the prototype.");
  }
  return { nodes, leaves, splits, headings, width };
}

interface Visible {
  readonly order: number[];
  readonly opened: Set<number>;
}

function visible(nodes: Group[], layout: Layout): Visible {
  const overrides = new Map(
    layout.expanded.map((item) => [JSON.stringify(item.path), item.expanded]),
  );
  const opened = new Set<number>();
  const order = [0];
  function visit(index: number, path: readonly (string | null)[]): void {
    order.push(index);
    const node = nodes[index];
    if (!node?.children) {
      return;
    }
    const next = overrides.size > 0 ? [...path, node.label] : path;
    const open = overrides.size > 0 ? overrides.get(JSON.stringify(next)) : undefined;
    if (open ?? node.depth <= layout.expand_depth) {
      opened.add(index);
      for (const child of node.children) {
        visit(child, next);
      }
    }
  }
  for (const child of nodes[0]?.children ?? []) {
    visit(child, []);
  }
  return { opened, order };
}

export { group, visible };
export type { Tree, Group, Visible };
