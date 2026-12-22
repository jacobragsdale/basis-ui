/* One run of `useView`'s effect: it opens a view once its dataset is loaded, reports what the engine sends while the
 * run lasts, and closes the view when the run ends; a run that ends before its dataset loads opens none. */

import type { ParallaxClient } from "#engine/client.ts";
import type { Connection } from "#engine/connection.ts";
import type { ViewHandle } from "#engine/view.ts";
import type { ChartWindow, ViewListener, Viewport } from "#engine/view-types.ts";
import type { ChartFrameData } from "#frame/chart-data.ts";
import type { FrameData } from "#frame/frame.ts";

import { listenerFor, opening } from "./view-state.ts";
import type { Change, ViewState } from "./view-state.ts";

/** What an open view reported, under the dataset and engine it was opened on, and the attempt that opened it. */
interface Opened {
  readonly key: string;
  /** The attempt that opened the view: a later attempt starts afresh, never from what an earlier one reported. */
  readonly attempt: symbol;
  readonly handle: ViewHandle | null;
  readonly state: ViewState;
}

/** What a view opens with. */
interface Opening {
  readonly layoutJson: string;
  /** Whether the view waits for its dataset's first load whole, rather than opening on its first rows. */
  readonly whole: boolean;
  /** Null for a chart the engine reduces, which has no rows to ask for. */
  readonly viewport: Viewport | null;
  readonly chartWindow: ChartWindow | null;
}

/** Hands the hook a change to what it holds; null forgets an attempt that ended. */
type Report = (update: (was: Opened | null) => Opened | null) => void;

/** The newest of what a view opens with, null while its layout is not valid. */
interface Latest {
  readonly current: Opening | null;
}

/** Takes a chart's reduction, and the view it is of, out of the view's state, returning whether it did. */
type ChartSink = (chart: ChartFrameData, view: ViewHandle) => boolean;

/** Takes a frame out of the view's state, returning whether it did. */
type FrameSink = (frame: FrameData) => boolean;

/** What may take a view's reports out of its state: its chart's reductions, and its frames. */
interface Sinks {
  readonly chart: ChartSink;
  readonly frame: FrameSink;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** What a view opens on: the dataset, and the connection to the engine that holds it. */
interface Source {
  readonly dataset: string;
  readonly connection: Connection;
}

/** One attempt to open a view, for one run of the hook's effect. */
class ViewAttempt {
  readonly #key: string;
  readonly #id = Symbol("view attempt");
  readonly #report: Report;
  readonly #sinks: Sinks;
  #live = true;
  #view: ViewHandle | null = null;
  #source: Source | null = null;
  #layoutJson: string | null = null;
  /** What the hook was last told, or null before anything was. */
  #reported: Opened | null = null;

  /** `key` names the dataset and engine the view opens on; what it reports under another key is not its own.
   * `sinks` may take each chart reduction and each frame, which then stay out of the state. */
  public constructor(key: string, report: Report, sinks: Sinks) {
    this.#key = key;
    this.#report = report;
    this.#sinks = sinks;
  }

  /** The layout the view was last opened with, or null before it opens. */
  public get layoutJson(): string | null {
    return this.#layoutJson;
  }

  /** Opens the view once its dataset is loaded, with the newest of what `latest` holds then, and asks for its first
   * window. */
  public async open(
    client: Pick<ParallaxClient, "connectionFor">,
    dataset: string,
    latest: Latest,
  ): Promise<void> {
    const whole = latest.current?.whole ?? false;
    try {
      /* A view's effect runs before the effects of the components above it, so a dataset that a page loads for the
       * chart or grid below it starts loading only after this. The rest of the effects run first. */
      await Promise.resolve();
      if (!this.#live) {
        return;
      }
      this.#openOn({ connection: await client.connectionFor(dataset, whole), dataset }, latest);
    } catch (error: unknown) {
      this.#change((state) => ({ ...state, error: describe(error), status: "failed" }));
    }
  }

  /**
   * Opens the view again with `next`, as a new view on the same engine, closing the one before. The engine never opens
   * a view it refused, and answers every later change of it with the same refusal, so a corrected layout opens anew.
   */
  public reopen(next: Opening): void {
    const source = this.#source;
    if (!this.#live || source === null) {
      return;
    }
    this.#view?.close();
    this.#layoutJson = next.layoutJson;
    this.#view = null;
    this.#change(() => opening);
    this.#opened(source.connection.open(source.dataset, next.layoutJson, this.#listener()), next);
  }

  /** Ends the run: nothing more is reported, the view closes, and the hook forgets what it reported, so neither its
   * closed view nor its state outlives it. */
  public end(): void {
    this.#live = false;
    this.#view?.close();
    this.#report((was) => (was?.attempt === this.#id ? null : was));
  }

  /** Opens the view on `source`, once its dataset has loaded, with the layout and windows asked for by then. A run that
   * ended while the dataset loaded opens nothing. */
  #openOn(source: Source, latest: Latest): void {
    const first = latest.current;
    if (!this.#live || first === null) {
      return;
    }
    this.#source = source;
    this.#layoutJson = first.layoutJson;
    this.#opened(source.connection.open(source.dataset, first.layoutJson, this.#listener()), first);
  }

  #listener(): ViewListener {
    return listenerFor({
      change: (next) => {
        this.#change(next);
      },
      isClosed: () => this.#view?.isClosed ?? false,
      takeChart: (chart) =>
        this.#live && this.#view !== null && this.#sinks.chart(chart, this.#view),
      takeFrame: (frame) => this.#live && this.#sinks.frame(frame),
    });
  }

  /** Keeps the view that opened, and asks for its first windows. */
  #opened(view: ViewHandle, first: Opening): void {
    this.#view = view;
    if (first.viewport !== null) {
      view.setViewport(first.viewport);
    }
    if (first.chartWindow !== null) {
      view.setChartWindow(first.chartWindow);
    }
    this.#change((state) => state);
  }

  /** Tells the hook of a change, and of one that changes nothing, as a scroll's frames mostly are, nothing: React keeps
   * even an update that leaves its state as it was until the component next renders, and with it the frame it came
   * from. */
  #change(next: Change): void {
    if (!this.#live) {
      return;
    }
    const before = this.#reported;
    const state = next(before?.state ?? opening);
    if (before?.handle === this.#view && before.state === state) {
      return;
    }
    const reported = { attempt: this.#id, handle: this.#view, key: this.#key, state };
    this.#reported = reported;
    this.#report(() => reported);
  }
}

export { ViewAttempt };
export type { ChartSink, FrameSink, Latest, Opened, Opening, Report, Sinks };
