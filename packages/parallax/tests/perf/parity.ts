/* Run after the scale harness wrote its fixtures. Compare actual decoded windows,
 * including the display/copy contract. The reference engine runs only in this test. */
import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import { deepStrictEqual } from "node:assert";
import { readFileSync } from "node:fs";
import { tableFromIPC } from "apache-arrow";
import { initSync, Worker } from "#wasm/parallax_wasm.js";
import { decodeFrame } from "#frame/frame.ts";
import type { FrameData } from "#frame/frame.ts";
import { parseLayout } from "#layout/layout.ts";
import { ClientMessageSchema, ServerMessageSchema, FrameSchema } from "#proto/parallax_pb.ts";
import type { ClientBody } from "#engine/view-types.ts";
import { Query } from "#prototype/query.ts";
import { Source } from "#prototype/table.ts";
import { frame, viewOf } from "#prototype/view.ts";
import type { View, Window } from "#prototype/view.ts";
import { benchKeys, firstLayout, stepsOf } from "./harness/protocol.ts";
import type { BenchDataset, Step } from "./harness/protocol.ts";
import { arrowFile } from "./data.ts";

const rows = 250_000;
const viewId = 1;
const pageSize = 31;
const columnCount = 100;
const zero = 0n;

function send(engine: Worker, body: ClientBody): Uint8Array {
  const message = create(ClientMessageSchema, { body });
  const bytes: unknown = engine.handle(toBinary(ClientMessageSchema, message))[0];
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError("No reference reply.");
  }
  const reply = fromBinary(ServerMessageSchema, bytes).body;
  if (reply.case === "error") {
    throw new Error(reply.value.message);
  }
  return bytes;
}

function snapshot(data: FrameData): unknown {
  const { tree, columns, groups, firstRow, totalRows, totalColumns } = data;
  return {
    firstRow,
    totalRows,
    totalColumns,
    headers: columns.map(({ title, name, split, numeric }) => ({ title, name, split, numeric })),
    records: Array.from({ length: data.rowCount }, (_item, row) => ({
      tree: tree ? [tree.label(row), tree.kind(row), tree.depth(row), tree.expanded(row)] : null,
      groups: groups.map((group) => group.value(row)),
      cells: columns.map((column) => [
        column.value(row),
        column.flag(row),
        column.text(row),
        column.copy(row),
      ]),
    })),
  };
}

function checkWindow(engine: Worker, view: View, window: Window): void {
  const bytes = send(engine, { case: "fetchWindow", value: { viewId, ...window } });
  const reply = fromBinary(ServerMessageSchema, bytes).body;
  if (reply.case !== "frame") {
    throw new Error("Expected a reference frame.");
  }
  const candidate = create(FrameSchema, frame(view, window, true));
  deepStrictEqual(snapshot(decodeFrame(candidate)), snapshot(decodeFrame(reply.value)));
}

function checkStep(engine: Worker, query: Query, step: Step): void {
  process.stdout.write(`Checking ${step.name}\n`);
  const layout = parseLayout(step.layout);
  const view = viewOf(query, layout);
  send(engine, {
    case: "openView",
    value: { viewId, dataset: layout.dataset, layoutJson: JSON.stringify(layout) },
  });
  const middle = Math.floor(view.order.length / 2);
  for (const start of new Set([0, middle, Math.max(0, view.order.length - pageSize)])) {
    checkWindow(engine, view, {
      firstRow: BigInt(start),
      rowCount: BigInt(pageSize),
      firstColumn: 0,
      columnCount,
    });
  }
  const close = create(ClientMessageSchema, {
    requestId: zero,
    body: { case: "closeView", value: { viewId } },
  });
  engine.handle(toBinary(ClientMessageSchema, close));
}

function check(dataset: BenchDataset): void {
  const engine = new Worker();
  const bytes = readFileSync(arrowFile(dataset, rows));
  const query = new Query(new Source(tableFromIPC(bytes)), benchKeys[dataset]);
  send(engine, { case: "hello", value: { protocolVersion: 1 } });
  engine.loadTable(dataset, bytes, benchKeys[dataset], 0, undefined, rows);
  const steps = [{ name: dataset, layout: firstLayout(dataset) }, ...stepsOf(dataset)];
  for (const step of steps) {
    checkStep(engine, query, step);
  }
  engine.free();
}

initSync({ module: readFileSync(new URL("../../wasm/parallax_wasm_bg.wasm", import.meta.url)) });
check("trades");
check("positions");
