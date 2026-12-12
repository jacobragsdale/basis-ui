import { Decimal, Float64, Int64 } from "apache-arrow";
import { describe, expect, test } from "vite-plus/test";
import { BrowserEngine } from "#engine/browser-engine.ts";
import type { ViewHandle } from "#engine/view.ts";
import type { FrameData } from "#frame/frame.ts";
import type { LayoutInput } from "#layout/layout.ts";
import { parseLayout } from "#layout/layout.ts";
import { Batch } from "#prototype/ipc.ts";
import { startWorker } from "./data.ts";

const dataset = "positions";
const windowOfRows = { firstRow: 0, firstColumn: 0, rowCount: 100, columnCount: 100 };
const grouped = {
  group_by: ["book", "sector"],
  split_by: ["side"],
  expand_depth: 1,
  measures: [
    { aggregate: "sum", column: "amount" },
    { aggregate: "count_all" },
    { aggregate: "count", column: "amount" },
  ],
} satisfies LayoutInput;

function start(): Worker {
  return new Worker(new URL("typescript-only.ts", import.meta.url), {
    type: "module",
  });
}

function positions(change = 0n): ArrayBuffer {
  const batch = new Batch();
  batch.add("id", [4n, 3n, 2n, 1n, 5n], { type: new Int64() });
  batch.add("book", ["Omega", "Alpha", null, "Alpha", "Alpha"]);
  batch.add("sector", ["Aa", "BB", "Energy", "Aa", null]);
  batch.add("side", ["Long", null, "Long", "Short", "Long"]);
  batch.add("amount", [9_007_199_254_740_993n + change, -24n, 1n, null, 3n], {
    type: new Decimal(2, 38),
  });
  batch.add("price", [1, 2, 3, Number.NaN, null], { type: new Float64() });
  return new Uint8Array(batch.bytes(5)).buffer;
}

async function open(
  engine: BrowserEngine,
  layout: LayoutInput,
): Promise<{ view: ViewHandle; frames: FrameData[]; errors: string[]; status: string[] }> {
  const connection = await engine.connectionFor(dataset);
  const errors: string[] = [];
  const frames: FrameData[] = [];
  const status: string[] = [];
  const view = connection.open(dataset, JSON.stringify(parseLayout({ ...layout, dataset })), {
    frame: (frame) => {
      frames.push(frame);
    },
    error: (error) => {
      errors.push(error);
    },
    status: (message) => {
      status.push(message.refreshError);
    },
  });
  view.setViewport(windowOfRows);
  await view.fetch(windowOfRows);
  return { view, frames, errors, status };
}

function contents(frame: FrameData): unknown {
  const { columns, tree, groups, totalColumns, totalRows } = frame;
  return {
    totalColumns,
    totalRows,
    headers: columns.map(({ name, title, split, numeric }) => ({ name, title, split, numeric })),
    rows: Array.from({ length: frame.rowCount }, (_entry, row) => ({
      cells: columns.map((column) => [
        column.value(row),
        column.text(row),
        column.copy(row),
        column.flag(row),
      ]),
      groups: groups.map((group) => group.value(row)),
      tree: [tree?.label(row), tree?.depth(row), tree?.kind(row), tree?.expanded(row)],
    })),
  };
}

async function snapshot(worker: () => Worker, layout: LayoutInput): Promise<unknown> {
  const engine = new BrowserEngine(worker);
  try {
    await engine.load(dataset, new Response(positions()), { primaryKey: "id" });
    const { view, errors } = await open(engine, layout);
    const data = await view.fetch(windowOfRows);
    const list = await view.distinctValues("book", "", 10);
    expect(errors).toEqual([]);
    view.close();
    return { data: contents(data), list };
  } finally {
    engine.close();
  }
}

const layouts: LayoutInput[] = [
  {},
  { columns: ["book", "id"], pinned: ["id"], sort: [{ column: "price", descending: true }] },
  { filters: [{ column: "book", op: "not_contains", value: "AL" }] },
  { filters: [{ column: "book", op: "eq", value: "missing" }] },
  { sort: [{ column: "amount" }], formats: { amount: { decimals: 1, negative: "parentheses" } } },
  grouped,
  { ...grouped, group_sort: { by: { measure: 0 }, descending: true } },
  { ...grouped, split_by: ["side", "sector"], expanded: [{ path: ["Alpha"], expanded: false }] },
  { ...grouped, measures: [{ aggregate: "count_all" }, { aggregate: "count_all" }] },
];

describe("TypeScript through the production browser client", () => {
  test.each(layouts)("agrees with the production worker for %j", async (layout) => {
    const expected = await snapshot(startWorker, layout);
    expect(await snapshot(start, layout)).toStrictEqual(expected);
  });

  test("keeps two independent views current, preserves a failed reload and releases on close", async () => {
    const engine = new BrowserEngine(start);
    try {
      await engine.load(dataset, positions());
      const flat = await open(engine, {});
      const pivot = await open(engine, grouped);
      await engine.load(dataset, positions(100n));
      expect(flat.frames.at(-1)?.pushed).toBe(true);
      expect(pivot.frames.at(-1)?.pushed).toBe(true);
      const before = await pivot.view.fetch(windowOfRows);
      expect(before.columns.at(-3)?.copy(0)).toBe("90071992547410.73");
      await expect(engine.load(dataset, new ArrayBuffer(9))).rejects.toThrow();
      expect(flat.status.at(-1)).toBeTruthy();
      await engine.unload(dataset);
      expect(contents(await pivot.view.fetch(windowOfRows))).toStrictEqual(contents(before));
      flat.view.close();
      pivot.view.close();
      await expect(pivot.view.fetch(windowOfRows)).rejects.toThrow(/closed/u);
    } finally {
      engine.close();
    }
  });

  test("expands one path, keeps copies independent and recovers after a refusal", async () => {
    const engine = new BrowserEngine(start);
    try {
      await engine.load(dataset, positions());
      const { view, frames, errors } = await open(engine, grouped);
      view.setExpanded(["Alpha"], false);
      const copy = await view.fetch({
        ...windowOfRows,
        firstRow: 1,
        rowCount: 1,
        firstColumn: 1,
        columnCount: 1,
      });
      expect(copy.tree?.expanded(0)).toBe(false);
      expect(copy.firstColumn).toBe(1);
      expect(frames.at(-1)?.firstRow).toBe(0);
      view.update(JSON.stringify({ dataset, detail: true }));
      view.update(JSON.stringify({ dataset, columns: ["id"] }));
      const final = await view.fetch(windowOfRows);
      expect(errors).toHaveLength(1);
      expect(final.totalColumns).toBe(1);
      expect(final.configVersion).toBe(2n);
      view.close();
    } finally {
      engine.close();
    }
  });
});
