import { Int64 } from "apache-arrow";
import type { DistinctValues } from "#proto/parallax_pb.ts";
import { show } from "./display.ts";
import { Batch } from "./ipc.ts";
import { compare } from "./order.ts";
import type { Key } from "./source.ts";
import type { View } from "./view.ts";

const defaultLimit = 1000;

/** A pick-list applies the other filters, so an edit can add a previously hidden value. */
function counts({ query, layout }: View, request: DistinctValues): Map<Key, number> {
  const { column, search } = request;
  const filters = layout.filters.filter(
    (filter) => filter.column !== column || filter.columns.length > 0,
  );
  if (search !== "") {
    filters.push({ column, columns: [], op: "contains", value: search, values: [] });
  }
  const read = query.source.column(column).accessor();
  const result = new Map<Key, number>();
  for (const row of query.rows({ ...layout, filters, sort: [] })) {
    const value = read(row);
    result.set(value, (result.get(value) ?? 0) + 1);
  }
  return result;
}

function distinct(view: View, request: DistinctValues): { truncated: boolean; values: Uint8Array } {
  const result = counts(view, request);
  const keys = [...result.keys()]
    .toSorted((left, right) => compare(left, right))
    .slice(0, request.limit || defaultLimit);
  const { column: name } = request;
  const { type, read } = view.query.source.column(name);
  const text = show({ name, type, read, title: name, format: view.layout.formats[name] });
  const batch = new Batch();
  batch.add("value", keys, { type });
  batch.add(
    "text",
    keys.map((value) => (value === null ? "(blank)" : text(value))),
  );
  batch.add(
    "count",
    keys.map((value) => result.get(value) ?? 0),
    { type: new Int64() },
  );
  return { truncated: result.size > keys.length, values: batch.bytes(keys.length) };
}

export { distinct };
