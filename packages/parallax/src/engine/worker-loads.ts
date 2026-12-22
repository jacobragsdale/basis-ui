/* The worker's loads. Each reads its stream a record batch at a time, and between batches the worker answers the page's
 * other messages, so that views open on a first load's rows so far, which reach them each time the engine publishes
 * more. One load reads at a time, in the order the page sent them, except that a load waiting for more of its stream
 * lets the next read, so a slow response holds up only its own dataset. A dataset's loads and unloads run one after
 * another. A response's body comes a piece at a time as the page receives it; its pieces wait here until their load
 * reads them, and are handed to the engine, which reads them in place, outside its own memory. Once it has read past
 * some, their buffers go back to the page, which reads more of the body into them, as `body-buffers.ts` says. The body
 * of a response the worker fetched itself is read here the same way, its buffers never leaving. */

import type { Worker as Engine } from "#wasm/parallax_wasm.js";

import { BodyBuffers, BodyPieces } from "./body-buffers.ts";
import type { FromWorker, LoadBytes, LoadEnd, LoadRequest } from "./messages.ts";
import { streamBody } from "./stream.ts";
import type { KeptBody } from "./worker-fetches.ts";

/** What the loads need of the worker that serves them. */
interface WorkerSide {
  /** Sends the page a message, moving the buffers in `transfer`. */
  readonly post: (message: FromWorker, transfer?: Transferable[]) => void;
  /** Sends the engine's encoded replies to the page, in order. */
  readonly reply: (replies: readonly unknown[]) => void;
  /** Runs work on the engine, returning what it returns, or null when it failed, which goes to `failed`, or trapped,
   * which the worker reports once. */
  readonly run: <TResult>(work: () => TResult, failed: (message: string) => void) => TResult | null;
  readonly trapped: () => boolean;
}

/** A load the page asked for: its stream's pieces that the engine has not read past, whether the stream has ended and
 * the engine been told, and why it failed on its way, if it did. */
interface LoadTask {
  readonly request: LoadRequest;
  readonly pieces: BodyPieces;
  /** The buffers a body the worker fetched is read into, or null for one that comes from the page. */
  readonly buffers: BodyBuffers | null;
  /** Says that the load is over, which stops a body still being read here. */
  readonly over: () => void;
  ended: boolean;
  told: boolean;
  /** When the page was last told where the load stands, by `performance.now()`. */
  toldAt: number;
  error: string | null;
  /** Wakes the load when it waits for its stream. */
  wake: (() => void) | null;
}

/** The least time between the reports of a reload's progress, in milliseconds. */
const reloadReportMs = 250;

/** Where a step of a load left it, as the engine reports it. */
interface Stepped {
  readonly rows: number;
  readonly expectedRows: number | null;
  readonly estimated: boolean;
  readonly shown: boolean;
  readonly published: boolean;
  readonly waiting: boolean;
  readonly ended: boolean;
  /** How far into the stream the engine has read: it reads nothing before that again. */
  readonly readBytes: number;
}

/** A step's report as the engine returns it, a plain object of `Stepped`'s fields. */
function steppedOf(value: unknown): Stepped {
  const field = (name: keyof Stepped): unknown =>
    typeof value === "object" && value !== null ? Reflect.get(value, name) : undefined;
  const expected = field("expectedRows");
  return {
    ended: field("ended") === true,
    estimated: field("estimated") === true,
    expectedRows: typeof expected === "number" ? expected : null,
    published: field("published") === true,
    readBytes: Number(field("readBytes") ?? 0),
    rows: Number(field("rows")),
    shown: field("shown") === true,
    waiting: field("waiting") === true,
  };
}

/** How a load or an export lets the worker answer the page's other messages, such as a view opening on the rows so far,
 * before it goes on: a message to itself runs after what is already queued, without a timer's delay. One channel serves
 * the whole load, rather than one for each batch, and is closed when the load ends. */
interface Turns {
  /** Waits until the messages queued before it have run. */
  readonly yieldToPage: () => Promise<void>;
  readonly close: () => void;
}

function openTurns(): Turns {
  const channel = new MessageChannel();
  const waiting: (() => void)[] = [];
  channel.port1.addEventListener("message", () => {
    waiting.shift()?.();
  });
  channel.port1.start();
  return {
    close: (): void => {
      channel.port1.close();
      channel.port2.close();
    },
    yieldToPage: async (): Promise<void> => {
      const { promise, resolve } = Promise.withResolvers<null>();
      waiting.push(() => {
        resolve(null);
      });
      channel.port2.postMessage(null);
      await promise;
    },
  };
}

/** Waits until more of a load's stream has come, or it has ended or failed. */
async function arrival(task: LoadTask): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<null>();
  task.wake = (): void => {
    task.wake = null;
    resolve(null);
  };
  await promise;
}

/** Lets one load read at a time, in the order they ask. */
class Turn {
  #last: Promise<unknown> = Promise.resolve();

  /** Waits for the turn, and returns what gives it up. */
  public async take(): Promise<() => void> {
    const before = this.#last;
    const { promise, resolve } = Promise.withResolvers<null>();
    this.#last = promise;
    await before;
    return () => {
      resolve(null);
    };
  }
}

/** Whether a load has nothing new to read: its step waited, and no piece, end or failure has come since. */
function idle(task: LoadTask, stepped: Stepped): boolean {
  const unchanged = task.pieces.handedOver && task.error === null && task.ended === task.told;
  return stepped.waiting && unchanged;
}

/** Hands the engine the pieces of a load's stream that have come, and says when it has ended. */
function feed(engine: Engine, task: LoadTask): void {
  const { dataset } = task.request;
  task.pieces.handOver((piece) => {
    engine.addLoadBytes(dataset, piece);
  });
  if (task.ended && !task.told) {
    engine.endLoadBytes(dataset);
    task.told = true;
  }
}

/** The worker's loads: each dataset's one after another, and one of them reading at a time. */
class WorkerLoads {
  readonly #side: WorkerSide;
  readonly #tasks = new Map<number, LoadTask>();
  readonly #turn = new Turn();
  /** Each dataset's loads and unloads still to end, as a promise of the last. */
  readonly #queues = new Map<string, Promise<void>>();

  public constructor(side: WorkerSide) {
    this.#side = side;
  }

  /** Starts a load once its dataset's loads before it have ended; a body's pieces wait meanwhile. `kept` is the body
   * of a response the worker fetched, when the load reads one. */
  public start(engine: Engine, request: LoadRequest, kept: KeptBody | null = null): void {
    const whole = request.bytes;
    const { promise: answer, resolve } = Promise.withResolvers<null>();
    const buffers = kept === null ? null : new BodyBuffers();
    const task: LoadTask = {
      buffers,
      ended: whole !== null,
      error: null,
      over: (): void => {
        resolve(null);
      },
      pieces: new BodyPieces(),
      request,
      told: false,
      toldAt: Number.NEGATIVE_INFINITY,
      wake: null,
    };
    if (whole !== null) {
      task.pieces.push(new Uint8Array(whole));
    }
    this.#tasks.set(request.id, task);
    if (kept !== null && buffers !== null) {
      this.#readHere(request, kept, { answer, buffers });
    }
    this.after(request.dataset, async () => this.#guarded(engine, task));
  }

  /** Runs `work` once the loads of `dataset` started before it have ended. */
  public after(dataset: string, work: () => void | Promise<void>): void {
    const last = (this.#queues.get(dataset) ?? Promise.resolve()).then(work);
    this.#queues.set(dataset, last);
    last
      .finally(() => {
        if (this.#queues.get(dataset) === last) {
          this.#queues.delete(dataset);
        }
      })
      .catch(reportError);
  }

  /** Keeps the next piece of a load's body for the load to read. */
  public bytes(message: LoadBytes): void {
    const task = this.#tasks.get(message.id);
    if (task !== undefined && !task.ended) {
      task.pieces.push(message.bytes);
      task.wake?.();
    }
  }

  /** Notes that a load's body has ended, or failed on its way. */
  public end(message: LoadEnd): void {
    const task = this.#tasks.get(message.id);
    if (task !== undefined && !task.ended) {
      task.ended = true;
      task.error = message.error;
      task.wake?.();
    }
  }

  /** Reads the body of a response the worker fetched into its load's pieces, as the page sends those of its own. */
  #readHere(
    { dataset, id, maxBytes }: LoadRequest,
    { body, signal }: KeptBody,
    reading: { readonly answer: Promise<null>; readonly buffers: BodyBuffers },
  ): void {
    const post = (message: LoadBytes | LoadEnd): void => {
      if (message.kind === "load-bytes") {
        this.bytes(message);
      } else {
        this.end(message);
      }
    };
    const pipe = { ...reading, dataset, id, mostBytes: maxBytes, post, signal };
    streamBody(body, pipe).catch(reportError);
  }

  /** Runs one load, failing the worker if the load itself breaks, so the loads after it still run. */
  async #guarded(engine: Engine, task: LoadTask): Promise<void> {
    try {
      await this.#pump(engine, task);
    } catch (error: unknown) {
      this.#fatal(error instanceof Error ? error.message : String(error));
    }
  }

  #fatal(reason: string): void {
    this.#side.post({ kind: "fatal", message: `The parallax engine failed: ${reason}` });
  }

  /** Runs one load to its end: it starts in the engine, then reads the stream a batch at a time, letting other loads
   * read while it waits for pieces still on their way, and the page's other messages through between batches. */
  async #pump(engine: Engine, task: LoadTask): Promise<void> {
    const turns = openTurns();
    let release = await this.#turn.take();
    try {
      let stepped = this.#begin(engine, task) ? this.#step(engine, task) : null;
      /* oxlint-disable eslint/no-await-in-loop -- a load reads a batch at a time, letting the page and other loads in
       * between. */
      while (stepped !== null && !this.#side.trapped()) {
        if (idle(task, stepped)) {
          release();
          await arrival(task);
          release = await this.#turn.take();
        } else {
          await turns.yieldToPage();
        }
        stepped = this.#step(engine, task);
      }
      /* oxlint-enable eslint/no-await-in-loop */
    } finally {
      release();
      turns.close();
      task.over();
    }
    this.#tasks.delete(task.request.id);
  }

  #begin(engine: Engine, { request }: LoadTask): boolean {
    const begun = this.#side.run(
      () => {
        engine.beginLoad(
          request.dataset,
          request.primaryKey ?? undefined,
          request.nowMicros,
          request.sourceAsOfMicros ?? undefined,
          request.maxRows,
          request.expectedBytes ?? undefined,
        );
        return true;
      },
      (message) => {
        this.#side.post({ id: request.id, kind: "failed", message });
      },
    );
    return begun === true;
  }

  /** Reads a load's next record batch, if it has come. Returns null once the load is over, answered or failed. */
  #step(engine: Engine, task: LoadTask): Stepped | null {
    return this.#side.run(
      () => this.#read(engine, task),
      (message) => {
        this.#fail(engine, task, message);
      },
    );
  }

  #read(engine: Engine, task: LoadTask): Stepped | null {
    if (task.error !== null) {
      return this.#abandon(engine, task, task.error);
    }
    feed(engine, task);
    const next = steppedOf(engine.stepLoad(task.request.dataset));
    this.#giveBack(task, next);
    this.#tell(engine, task, next);
    return next.ended ? this.#finish(engine, task) : next;
  }

  /** Gives the buffers the engine has read past back to whoever reads the body, here or the page, while there is more
   * of it to read. */
  #giveBack({ buffers, ended, pieces, request }: LoadTask, { readBytes, waiting }: Stepped): void {
    const spent = pieces.spent(readBytes, waiting);
    if (spent === null || ended) {
      return;
    }
    if (buffers === null) {
      this.#side.post({ ...spent, id: request.id, kind: "load-read" }, spent.buffers);
    } else {
      buffers.returned(spent);
    }
  }

  /** Gives up a load whose stream failed on its way to the page. */
  #abandon(engine: Engine, task: LoadTask, reason: string): null {
    engine.abandonLoad(task.request.dataset);
    this.#fail(engine, task, reason);
    return null;
  }

  /** Ends a load whose stream has ended, brings its views up to date, and answers with the rows. */
  #finish(engine: Engine, { request }: LoadTask): null {
    const rows = engine.finishLoad(request.dataset);
    this.#side.reply(engine.refresh());
    this.#side.post({ id: request.id, kind: "loaded", rows: Number(rows) });
    return null;
  }

  /** Brings the views a batch was published to, and tells the page where the load stands: a first load as its views
   * see more rows, and a reload, whose views wait, at most every {@link reloadReportMs}, so the page renders no more
   * often. */
  #tell(engine: Engine, task: LoadTask, next: Stepped): void {
    if (next.published) {
      this.#side.reply(engine.refresh());
    }
    const now = performance.now();
    const reloading = !next.shown && !next.waiting && !next.ended;
    if (next.published || (reloading && now - task.toldAt >= reloadReportMs)) {
      task.toldAt = now;
      const { rows, expectedRows, estimated, shown } = next;
      this.#side.post({
        estimated,
        expectedRows,
        id: task.request.id,
        kind: "progress",
        rows,
        shown,
      });
    }
  }

  /** Fails a load, bringing its views up to date first, such as a refused reload's, which say its refresh failed. */
  #fail(engine: Engine, { request }: LoadTask, message: string): void {
    this.#side.run(
      () => {
        this.#side.reply(engine.refresh());
      },
      (reason) => {
        this.#fatal(reason);
      },
    );
    this.#side.post({ id: request.id, kind: "failed", message });
  }
}

export { openTurns, WorkerLoads };
