/* The parallax engine in a Web Worker: the WebAssembly build of the session code, which answers byte for byte as the
 * native build does. `serve()` makes this worker answer the page, through the messages in `messages.ts`; the
 * package's worker entry, `src/worker.ts`, calls it.
 *
 * Loads read their streams a record batch at a time, answering the page's other messages in between, as
 * `worker-loads.ts` says, and exports write their files a few rows at a time the same way.
 *
 * A WebAssembly trap, such as running out of memory, leaves the engine unusable: its state may be half-changed and
 * its object stays borrowed. The worker then sends `trapped` and answers nothing more, and the page ends it, which
 * frees all its memory, and starts another. A panic in the engine traps the same way, so the worker asks the engine
 * what its last panic said and where, and sends that, and logs it, in place of the trap's bare `unreachable`. */

import init, { Worker as Engine, takePanic } from "#wasm/parallax_wasm.js";

import { parseToWorker } from "./messages.ts";
import type {
  ExportRequest,
  FromWorker,
  LoadRequest,
  ToWorker,
  UnloadRequest,
} from "./messages.ts";
import { cancelled } from "./stream.ts";
import { WorkerFetches } from "./worker-fetches.ts";
import { openTurns, WorkerLoads } from "./worker-loads.ts";

/** Sends the page a message, moving the buffers in `transfer` rather than copying them. */
function post(message: FromWorker, transfer: Transferable[] = []): void {
  globalThis.postMessage(message, { transfer });
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Whether an error came from the WebAssembly machine rather than from the engine's code: a trap, such as `unreachable`
 * when memory runs out, or a stack overflow, which the browser throws as a RangeError. The engine's own errors arrive
 * as plain Errors.
 */
function isTrap(error: unknown): error is Error {
  return error instanceof WebAssembly.RuntimeError || error instanceof RangeError;
}

/** What the engine's last panic said and where, or null: a trap without one ran out of memory. */
function panicOf(): string | null {
  try {
    return takePanic() ?? null;
  } catch {
    return null;
  }
}

/** Set once the engine has trapped; nothing more is answered. */
let trapped = false;

/** Ends this worker's use after a trap: tells the page, once, with the engine's panic if it panicked, and logs it. */
function reportTrap(error: Error): void {
  trapped = true;
  const message = panicOf() ?? `${error.name}: ${error.message}`;
  // oxlint-disable-next-line eslint/no-console -- a trap ends the engine; its cause belongs in the console.
  console.error(`The parallax engine stopped: ${message}`);
  post({ kind: "trapped", message });
}

/** Runs `work` on the engine and returns what it returns, or null. A trap ends this worker's use, and is reported
 * once; the engine's own errors go to `failed`, for the request they belong to. */
function run<TResult>(work: () => TResult, failed: (message: string) => void): TResult | null {
  if (trapped) {
    return null;
  }
  try {
    return work();
  } catch (error: unknown) {
    if (isTrap(error)) {
      reportTrap(error);
      return null;
    }
    failed(describe(error));
    return null;
  }
}

/** Sends the engine's encoded replies to the page, in order. */
function reply(replies: readonly unknown[]): void {
  for (const bytes of replies) {
    if (bytes instanceof Uint8Array) {
      post({ bytes, kind: "reply" }, [bytes.buffer]);
    }
  }
}

/** The loads the page asks for. */
const loads = new WorkerLoads({
  post,
  reply,
  run,
  trapped: (): boolean => trapped,
});

/** The requests the page has this worker send, whose bodies its loads read. */
const fetches = new WorkerFetches(post);

/** Starts a load, of a body kept here when it names one; the page may have ended that request meanwhile. */
function load(engine: Engine, request: LoadRequest): void {
  const { dataset, fetched, id } = request;
  const kept = fetched === null ? null : fetches.take(fetched);
  loads.start(engine, request, kept);
  if (fetched !== null && kept === null) {
    loads.end({ error: cancelled(dataset).message, id, kind: "load-end" });
  }
}

/** Sends the page the next rows of an export, or says it has them all. Returns whether more may follow. */
function exportStep(engine: Engine, id: number): boolean {
  const bytes = engine.stepCsv(id);
  if (bytes === undefined) {
    post({ bytes: null, id, kind: "exported" });
    return false;
  }
  post({ bytes, id, kind: "chunk" }, [bytes.buffer]);
  return true;
}

/** Writes an export's CSV a few rows at a time, answering the page's other messages, such as a scroll, in between. */
async function exportView(
  engine: Engine,
  { id, layout, loadVersion }: ExportRequest,
): Promise<void> {
  const step = (work: () => boolean): boolean =>
    run(work, (message) => {
      post({ id, kind: "failed", message });
    }) === true;
  const turns = openTurns();
  let more = step(() => {
    engine.beginCsv(id, layout, loadVersion ?? undefined);
    return true;
  });
  while (more) {
    more = step(() => exportStep(engine, id));
    // oxlint-disable-next-line eslint/no-await-in-loop -- an export writes a few rows at a time, letting the page in between.
    await turns.yieldToPage();
  }
  turns.close();
}

/** The engine's WebAssembly memory, once it has started. */
let memory: WebAssembly.Memory | null = null;

/** Drops a dataset once its loads before it have ended, and says what the memory holds then. */
function unload(engine: Engine, request: UnloadRequest): void {
  loads.after(request.dataset, () => {
    run(
      () => {
        engine.unloadTable(request.dataset);
        post({
          heldBytes: engine.heldBytes(),
          id: request.id,
          kind: "unloaded",
          memoryBytes: memory?.buffer.byteLength ?? 0,
        });
      },
      (message) => {
        post({ id: request.id, kind: "failed", message });
      },
    );
  });
}

/** Passes one encoded protocol message to the engine and its replies to the page. */
function protocol(engine: Engine, bytes: Uint8Array): void {
  run(
    () => {
      const replies: readonly unknown[] = engine.handle(bytes);
      reply(replies);
    },
    (reason) => {
      post({ kind: "fatal", message: `The parallax engine failed: ${reason}` });
    },
  );
}

/** A message the engine answers: any but those of the requests this worker sends. */
type ForEngine = Exclude<ToWorker, { readonly kind: "fetch" | "fetch-cancel" }>;

/** Handles one message from the page that the engine answers. */
function handle(engine: Engine, message: ForEngine): void {
  if (message.kind === "message") {
    protocol(engine, message.bytes);
  } else if (message.kind === "load") {
    load(engine, message);
  } else if (message.kind === "load-bytes") {
    loads.bytes(message);
  } else if (message.kind === "load-end") {
    loads.end(message);
  } else if (message.kind === "unload") {
    unload(engine, message);
  } else {
    exportView(engine, message).catch((error: unknown) => {
      post({ kind: "fatal", message: `The parallax engine failed: ${describe(error)}` });
    });
  }
}

/** The engine, started by the first message, which the page sends as soon as it starts this worker. */
let started: Promise<Engine> | null = null;

/** Starts the engine, whose WebAssembly sits beside this script. */
async function start(): Promise<Engine> {
  ({ memory } = await init());
  return new Engine();
}

/** Handles a message once the engine has started. Messages are handled in the order they came, since each waits on
 * the one start in turn; but a request is sent at once, to be on its way while the engine starts. */
async function receive(data: unknown): Promise<void> {
  started ??= start();
  const message = parseToWorker(data);
  if (message === null) {
    post({ kind: "fatal", message: "The parallax worker received a message it does not know." });
  } else if (message.kind === "fetch") {
    fetches.send(message);
  } else if (message.kind === "fetch-cancel") {
    fetches.cancel(message.id);
  } else {
    handle(await started, message);
  }
}

/** Tells the page the engine did not start, so that it fails every view and load with the reason. */
function notStarted(reason: unknown): void {
  post({ kind: "fatal", message: `The parallax engine did not start: ${describe(reason)}` });
}

/** Serves the page from this worker: from now on, each message the page sends is handled, in order. */
function serve(): void {
  globalThis.addEventListener("message", (event: MessageEvent<unknown>) => {
    receive(event.data).catch(notStarted);
  });
}

export { serve };
