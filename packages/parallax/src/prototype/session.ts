import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import type { MessageInitShape } from "@bufbuild/protobuf";
import { distinct } from "./distinct.ts";
import { parseLayout } from "#layout/layout.ts";
import type { Layout } from "#layout/layout.ts";
import { ClientMessageSchema, ServerMessageSchema } from "#proto/parallax_pb.ts";
import type { ClientMessage, TableStatusSchema, OpenView } from "#proto/parallax_pb.ts";
import type { Dataset } from "./load.ts";
import { viewOf, frame } from "./view.ts";
import type { Window, View } from "./view.ts";

const zero = 0n;
const version = 1;
type Body = NonNullable<MessageInitShape<typeof ServerMessageSchema>["body"]>;
interface Open {
  readonly viewId: number;
  readonly dataset: Dataset;
  readonly configVersion: bigint;
  readonly viewport: Window | undefined;
  readonly view: View;
}

function status(open: Open): MessageInitShape<typeof TableStatusSchema> {
  const { dataset, viewId } = open;
  return {
    viewId,
    loadVersion: dataset.version,
    rows: BigInt(dataset.query.source.table.numRows),
    loadedAtMicros: dataset.loadedAtMicros,
    nansToNull: dataset.nansToNull,
  };
}

function parse(json: string, name: string): Layout {
  const layout = parseLayout(JSON.parse(json));
  if (layout.dataset && layout.dataset !== name) {
    throw new Error("Layout names another dataset.");
  }
  return { ...layout, dataset: name };
}

function build(dataset: Dataset, layout: Layout, previous?: View): View {
  const formats = { ...dataset.formats, ...layout.formats };
  return { ...viewOf(dataset.query, { ...layout, formats }, previous), layout };
}

function encoded(requestId: bigint, body: Body): Uint8Array {
  return toBinary(ServerMessageSchema, create(ServerMessageSchema, { requestId, body }));
}

function draw(
  open: Open,
  viewport: Window,
  options: { requestId: bigint; fetch?: boolean; pushed?: boolean },
): Uint8Array {
  const { dataset, viewId, configVersion } = open;
  const data = frame(open.view, viewport, options.fetch);
  return encoded(options.requestId, {
    case: "frame",
    value: {
      ...data,
      viewId,
      configVersion,
      loadVersion: dataset.version,
      sourceAsOfMicros: dataset.sourceAsOfMicros,
      pushed: options.pushed ?? false,
    },
  });
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function expand(
  current: Open,
  { pathJson, expanded }: { pathJson: string; expanded: boolean },
): Open {
  const { view, dataset } = current;
  const path: unknown = JSON.parse(pathJson);
  const keep = view.layout.expanded.filter(
    (item) => JSON.stringify(item.path) !== JSON.stringify(path),
  );
  const layout = parseLayout({ ...view.layout, expanded: [...keep, { path, expanded }] });
  return { ...current, view: build(dataset, layout, view) };
}

function changed(current: Open, body: ClientMessage["body"]): Open {
  if (body.case === "setViewport") {
    return { ...current, viewport: body.value };
  }
  const { dataset, view } = current;
  if (body.case === "updateView") {
    const { configVersion, layoutJson, viewport } = body.value;
    const layout = parse(layoutJson, view.layout.dataset);
    return {
      ...current,
      configVersion,
      viewport: viewport ?? current.viewport,
      view: build(dataset, layout, view),
    };
  }
  if (body.case === "setExpanded") {
    return expand(current, body.value);
  }
  throw new Error(`Unsupported TypeScript worker operation: ${String(body.case)}`);
}
class Session {
  readonly #tables = new Map<string, Dataset>();
  readonly #views = new Map<number, Open>();
  readonly #send: (bytes: Uint8Array) => void;

  public constructor(send: (bytes: Uint8Array) => void) {
    this.#send = send;
  }

  public unload(name: string): number {
    this.#tables.delete(name);
    const held = new Set(this.#tables.values());
    for (const open of this.#views.values()) {
      held.add(open.dataset);
    }
    let bytes = 0;
    for (const table of held) {
      for (const batch of table.query.source.table.batches) {
        bytes += batch.data.byteLength;
      }
    }
    return bytes;
  }

  public failed(name: string, message: string, stamp: number): void {
    for (const open of this.#views.values()) {
      if (open.dataset === this.#tables.get(name)) {
        this.#send(
          encoded(zero, {
            case: "tableStatus",
            value: { ...status(open), refreshError: message, refreshFailedAtMicros: BigInt(stamp) },
          }),
        );
      }
    }
  }

  // Stage every affected view and frame before replacing the last good load.
  public replace(name: string, dataset: Dataset): void {
    const pending: Open[] = [];
    const replies: Uint8Array[] = [];
    const stage = (current: Open): void => {
      if (current.dataset === this.#tables.get(name)) {
        const open = { ...current, dataset, view: build(dataset, current.view.layout) };
        pending.push(open);
        replies.push(encoded(zero, { case: "tableStatus", value: status(open) }));
        if (open.viewport) {
          replies.push(draw(open, open.viewport, { requestId: zero, pushed: true }));
        }
      }
    };
    for (const current of this.#views.values()) {
      stage(current);
    }
    this.#tables.set(name, dataset);
    for (const open of pending) {
      this.#views.set(open.viewId, open);
    }
    for (const reply of replies) {
      this.#send(reply);
    }
  }

  public handle(bytes: Uint8Array): void {
    const message = fromBinary(ClientMessageSchema, bytes);
    try {
      this.#answer(message);
    } catch (error: unknown) {
      const { body, requestId } = message;
      const viewId = body.case === "hello" || !body.value ? 0 : body.value.viewId;
      this.#send(encoded(requestId, { case: "error", value: { viewId, message: reason(error) } }));
    }
  }

  #open(requestId: bigint, { dataset: name, layoutJson, viewId }: OpenView): void {
    const dataset = this.#tables.get(name);
    if (!dataset) {
      throw new Error(`Unknown dataset: ${name}`);
    }
    const view = build(dataset, parse(layoutJson, name));
    const open = { viewId, view, dataset, configVersion: zero, viewport: undefined };
    this.#views.set(viewId, open);
    this.#send(
      encoded(requestId, {
        case: "viewOpened",
        value: {
          viewId,
          layoutJson: JSON.stringify(view.layout),
          tableSchema: dataset.schema,
          status: status(open),
        },
      }),
    );
  }
  #answer({ requestId, body }: ClientMessage): void {
    if (body.case === "hello") {
      if (body.value.protocolVersion !== version) {
        throw new Error("Wrong protocol version.");
      }
      this.#send(encoded(requestId, { case: "welcome", value: { protocolVersion: version } }));
      return;
    }
    if (!body.value) {
      throw new Error("Empty message.");
    }
    this.#dispatch(body, requestId, body.value.viewId);
  }
  #dispatch(body: ClientMessage["body"], requestId: bigint, viewId: number): void {
    if (body.case === "closeView") {
      this.#views.delete(viewId);
      return;
    }
    if (body.case === "openView") {
      this.#open(requestId, body.value);
      return;
    }
    this.#request({ body, requestId, viewId });
  }
  #request({
    body,
    requestId,
    viewId,
  }: {
    body: ClientMessage["body"];
    requestId: bigint;
    viewId: number;
  }): void {
    const current = this.#views.get(viewId);
    if (!current) {
      throw new Error("Unknown view.");
    }
    if (body.case === "distinctValues") {
      const { column } = body.value;
      const result = distinct(current.view, body.value);
      this.#send(
        encoded(requestId, { case: "distinctValues", value: { column, viewId, ...result } }),
      );
      return;
    }
    this.#window(current, body, requestId);
  }
  #window(current: Open, body: ClientMessage["body"], requestId: bigint): void {
    if (body.case === "fetchWindow") {
      this.#send(draw(current, body.value, { requestId, fetch: true }));
      return;
    }
    this.#change(changed(current, body), requestId);
  }
  #change(next: Open, requestId: bigint): void {
    const reply = next.viewport ? draw(next, next.viewport, { requestId }) : null;
    this.#views.set(next.viewId, next);
    if (reply) {
      this.#send(reply);
    }
  }
}

export { Session, reason };
