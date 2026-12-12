/* Internal opt-in worker. Keep it outside the published entry graph. */
import { parseToWorker } from "#engine/messages.ts";
import type { FromWorker, LoadRequest, ToWorker } from "#engine/messages.ts";
import { load } from "./load.ts";
import { Session, reason } from "./session.ts";

function post(message: FromWorker): void {
  globalThis.postMessage(message, {
    transfer: message.kind === "reply" ? [message.bytes.buffer] : [],
  });
}

const session = new Session((bytes) => {
  post({ kind: "reply", bytes });
});
interface Pending {
  readonly request: LoadRequest;
  readonly pieces: Uint8Array[];
  error: string | null;
  done: boolean;
}
const loads = new Map<number, Pending>();
const queue: (Pending | { unload: string; id: number })[] = [];
let version = 0;

function finish({ request, pieces, error }: Pending): void {
  const { id, dataset } = request;

  try {
    if (error !== null) {
      throw new Error(error);
    }
    const table = load(request, pieces, BigInt(version));
    session.replace(dataset, table);
    post({ kind: "loaded", id, rows: table.query.source.table.numRows });
  } catch (error_: unknown) {
    const message = reason(error_);
    session.failed(dataset, message, request.nowMicros);
    post({ kind: "failed", id, message });
  }
}

function complete(task: Pending): void {
  loads.delete(task.request.id);
  version += 1;
  finish(task);
}

function drain(): void {
  while (queue.length > 0) {
    const [task] = queue;
    if (!task || ("done" in task && !task.done)) {
      return;
    }
    queue.shift();
    if ("unload" in task) {
      const heldBytes = session.unload(task.unload);
      post({ kind: "unloaded", id: task.id, heldBytes, memoryBytes: heldBytes });
    } else {
      complete(task);
    }
  }
}
function start(message: LoadRequest): void {
  const { bytes, id } = message;
  const pending = {
    request: message,
    pieces: bytes ? [new Uint8Array(bytes)] : [],
    done: bytes !== null,
    error: null,
  };
  loads.set(id, pending);
  queue.push(pending);
}
function chunk(message: Extract<ToWorker, { kind: "load-end" | "load-bytes" }>): void {
  const { id } = message;
  const pending = loads.get(id);
  if (!pending || pending.done) {
    return;
  }
  if (message.kind === "load-bytes") {
    pending.pieces.push(new Uint8Array(message.bytes));
    return;
  }
  pending.done = true;
  pending.error = message.error;
}

function enqueue(message: Exclude<ToWorker, { kind: "export" | "message" }>): void {
  const { id } = message;
  if (message.kind === "unload") {
    queue.push({ id, unload: message.dataset });
  } else if (message.kind === "load") {
    start(message);
  } else {
    chunk(message);
  }
  drain();
}

function receive(message: ToWorker): void {
  if (message.kind === "message") {
    session.handle(message.bytes);
    return;
  }
  const { id } = message;
  if (message.kind === "export") {
    post({ kind: "failed", id, message: "Export is unavailable in the TypeScript prototype." });
    return;
  }
  enqueue(message);
}

globalThis.addEventListener("message", (event: MessageEvent<unknown>) => {
  try {
    const message = parseToWorker(event.data);
    if (!message) {
      throw new Error("Unknown worker message.");
    }
    receive(message);
  } catch (error: unknown) {
    post({ kind: "fatal", message: reason(error) });
  }
});
