/* A chart's scene: what `<Chart>` draws, kept outside React. React hands it the layout, the frames and the theme, and
 * its elements through callback refs; it builds the draw model, paints the canvas once an animation frame at most,
 * moves the crosshair, the tooltip and the brush over it, and writes the status line, so that the pointer, the wheel
 * and the engine's frames redraw the chart without a React render. It calls React back only for what the chrome shows:
 * the legend, the plot's size, and the layout's changes. */

import type { ViewHandle } from "#engine/view.ts";
import type { ChartFrameData } from "#frame/chart-data.ts";
import type { FrameData } from "#frame/frame.ts";
import type { Layout, LayoutFilter, LayoutFormat, LayoutScalar } from "#layout/layout.ts";
import type { PageState } from "#theme/page.ts";

import { TextMeasurer } from "./measurer.ts";
import type { CategoryData, ChartModel, LegendEntry, Point } from "./model-types.ts";
import { ChartOverlay } from "./overlay.ts";
import type { OverlayElements } from "./overlay.ts";
import { brushFilters } from "./range.ts";
import type { Range } from "./range.ts";
import { SceneModel } from "./scene-model.ts";
import type { PlotSize } from "./scene-model.ts";
import { ChartPointer } from "./scene-pointer.ts";
import type { PointerScene } from "./scene-pointer.ts";
import { SceneView } from "./scene-view.ts";
import { hiddenLabels } from "./series-keys.ts";
import { ChartZoom } from "./zoom.ts";

/** A group selected by clicking its bar or slice, the outermost group column and the group's exact key; or a scatter's
 * dot, its id column and the id's exact value. */
interface ChartSelection {
  readonly column: string;
  readonly value: LayoutScalar;
  /** The group's label, as the chart shows it. */
  readonly label: string;
}

/** What a scene tells React. */
interface SceneHost {
  /** The chart changed its layout: a series hidden or shown, or a zoom recorded. */
  readonly layoutChange: (layout: Layout) => void;
  /** The filters a Shift-drag brush selects, or null once it is cleared. */
  readonly brushed: (filters: readonly LayoutFilter[] | null) => void;
  /** The group a click selected, or null once the selection is cleared. */
  readonly selected: (selection: ChartSelection | null) => void;
  /** The legend's entries changed. */
  readonly legend: (entries: readonly LegendEntry[]) => void;
  /** The plot's size and the chart's own, as they resize. */
  readonly resized: (plot: PlotSize, outer: PlotSize) => void;
}

/** The elements a scene draws in. */
interface SceneElements extends OverlayElements {
  readonly canvas: HTMLCanvasElement;
  readonly plot: HTMLElement;
  /** The status line's summary, if the chart shows one. */
  readonly summary: HTMLElement | null;
  /** The status line's time the data's source was read, if the chart shows one. */
  readonly asOf: HTMLElement | null;
  /** The text alternative, which a screen reader reads in place of the canvas. */
  readonly words: HTMLElement;
}

/** A part of a chart's markup the scene draws in or reads. */
type PartName =
  | "root"
  | "plot"
  | "canvas"
  | "crosshair"
  | "tip"
  | "band"
  | "words"
  | "summary"
  | "asOf";

/** The elements a scene attaches to: its own, and the chart's root, whose size decides its layout. */
interface AttachedElements extends SceneElements {
  readonly root: HTMLElement;
}

/** Each part's callback ref, and the scene attached to the parts that are there. */
class SceneParts {
  /** Each part's callback ref, which mounts it in the scene: the same function for the scene's life. */
  public readonly mount: Readonly<Record<PartName, (element: HTMLElement | null) => void>>;
  readonly #elements = new Map<PartName, HTMLElement>();
  readonly #attach: (elements: AttachedElements) => () => void;
  #detach: (() => void) | null = null;

  public constructor(attach: (elements: AttachedElements) => () => void) {
    this.#attach = attach;
    this.mount = {
      asOf: this.#refOf("asOf"),
      band: this.#refOf("band"),
      canvas: this.#refOf("canvas"),
      crosshair: this.#refOf("crosshair"),
      plot: this.#refOf("plot"),
      root: this.#refOf("root"),
      summary: this.#refOf("summary"),
      tip: this.#refOf("tip"),
      words: this.#refOf("words"),
    };
  }

  /** The element of a part, if it is on the page. */
  public get(name: PartName): HTMLElement | null {
    return this.#elements.get(name) ?? null;
  }

  #refOf(name: PartName): (element: HTMLElement | null) => void {
    return (element) => {
      if (element === this.#elements.get(name)) {
        return;
      }
      if (element === null) {
        this.#elements.delete(name);
      } else {
        this.#elements.set(name, element);
      }
      this.#reattach();
    };
  }

  /** Detaches from the parts that were there, and attaches to those there now, if every one it needs is. */
  #reattach(): void {
    this.#detach?.();
    this.#detach = null;
    const elements = this.#complete();
    if (elements !== null) {
      this.#detach = this.#attach(elements);
    }
  }

  #complete(): AttachedElements | null {
    const [root, plot, canvas, crosshair, tip] = [
      this.get("root"),
      this.get("plot"),
      this.get("canvas"),
      this.get("crosshair"),
      this.get("tip"),
    ];
    const [band, words] = [this.get("band"), this.get("words")];
    if (
      root === null ||
      plot === null ||
      !(canvas instanceof HTMLCanvasElement) ||
      crosshair === null
    ) {
      return null;
    }
    if (tip === null || band === null || words === null) {
      return null;
    }
    const [asOf, summary] = [this.get("asOf"), this.get("summary")];
    return { asOf, band, canvas, crosshair, plot, root, summary, tip, words };
  }
}

/** The scene's host, which React hands it in an effect, and the last sizes and legend it was told. The scene's elements
 * come earlier, through callback refs, so both can be known before there is a host: it is told them once it is set. */
class HostRelay {
  #host: SceneHost | null = null;
  #sizes: readonly [PlotSize, PlotSize] | null = null;
  #legend: readonly LegendEntry[] | null = null;

  /** The host, once React has set it. */
  public get host(): SceneHost | null {
    return this.#host;
  }

  /** Sets the host, and tells it the last sizes and legend at once. */
  public set(host: SceneHost): void {
    this.#host = host;
    if (this.#sizes !== null) {
      host.resized(...this.#sizes);
    }
    if (this.#legend !== null) {
      host.legend(this.#legend);
    }
  }

  /** The plot's size and the chart's own. */
  public resized(plot: PlotSize, outer: PlotSize): void {
    this.#sizes = [plot, outer];
    this.#host?.resized(plot, outer);
  }

  /** The legend's entries. */
  public legend(entries: readonly LegendEntry[]): void {
    this.#legend = entries;
    this.#host?.legend(entries);
  }
}

function sizeOf(element: HTMLElement): PlotSize {
  return { height: element.clientHeight, width: element.clientWidth };
}

/** One chart's scene, which the plot's listeners act on. */
class ChartScene implements PointerScene {
  public readonly zoom: ChartZoom;
  /** The callback refs of the elements the scene draws in. */
  public readonly parts = new SceneParts((elements) => this.#attach(elements));
  readonly #model: SceneModel;
  readonly #view: SceneView;
  readonly #host = new HostRelay();
  /** The brushed x range in axis positions, while dragging and after. */
  #brushed: Range | null = null;
  #handle: ViewHandle | null = null;
  #measurer: TextMeasurer | null = null;
  #readTokens: PageState["read"] | null = null;
  #frameRequest: number | null = null;

  public constructor() {
    this.#model = new SceneModel({
      changed: (): void => {
        this.schedule();
      },
      measure: (text, font): number | null => this.#measurer?.measure(text, font) ?? null,
    });
    this.#view = new SceneView(this.#model);
    this.zoom = new ChartZoom({
      ask: (range): void => {
        this.#ask(range);
      },
      extent: (): Range | null => this.extent(),
      record: (range): void => {
        this.#model.record(range, this.#changeLayout);
      },
      recorded: (): Range | null => this.#model.recordedRange(),
    });
  }

  /** What the scene tells React. */
  public setHost(host: SceneHost): void {
    this.#host.set(host);
  }

  /** The chart's layout, with its chart section. */
  public setLayout(layout: Layout | null): void {
    const before = this.#model.recordedRange();
    const rowsChanged = this.#model.setLayout(layout);
    if (rowsChanged && this.#brushed !== null) {
      this.clearBrush();
    }
    this.zoom.adopt(before);
  }

  /** The display formats the view's API declares, by column, which label the value axes unless the layout's own do. */
  public setDeclared(formats: Readonly<Record<string, LayoutFormat>>): void {
    this.#model.declared = formats;
    this.#model.changed();
  }

  /** The open view, which zooming asks for windows of, and grouped frames are checked against. */
  public setHandle(handle: ViewHandle | null): void {
    this.#handle = handle;
  }

  /** A chart reduction from the engine, of the view `handle`; a frame of another shape than the chart's now is
   * dropped. */
  public setFrame(frame: ChartFrameData, handle: ViewHandle): void {
    this.#handle = handle;
    this.#model.setFrame(frame, handle);
    this.#unselectGone();
  }

  /** A grouped view's frame, which bar charts, heatmaps and pies draw; `order` may put its groups in another order. */
  public setGroups(
    frame: FrameData | null,
    order: ((data: CategoryData) => CategoryData) | null,
  ): void {
    if (frame !== null) {
      this.#model.setGroups(frame, { handle: this.#handle, order });
      this.#unselectGone();
    }
  }

  /** Clears a selection of what the data no longer holds, and says so. */
  #unselectGone(): void {
    if (this.#model.unselectGone()) {
      this.#host.host?.selected(null);
    }
  }

  /** The plot's size, and whether the chart is compact. */
  public setSize(size: PlotSize, compact: boolean): void {
    this.#model.setSize(size, compact);
  }

  /** How to read the theme's tokens for an element: a new reader whenever they may have changed. */
  public setThemeReader(read: PageState["read"]): void {
    this.#readTokens = read;
    this.#readTheme();
  }

  /** Hides a legend entry's series, or shows it again. */
  public toggle(entry: LegendEntry): void {
    this.#model.toggled(entry, this.#changeLayout);
  }

  /** Draws everything again at the next animation frame. */
  public schedule(): void {
    this.#frameRequest ??= requestAnimationFrame(() => {
      this.#frameRequest = null;
      this.#view.render({ brush: this.#brushed, zoom: this.zoom });
      const legend = this.#view.takeLegend();
      if (legend !== null) {
        this.#host.legend(legend);
      }
    });
  }

  /** The model as drawn now. */
  public model(): ChartModel | null {
    return this.#model.model(this.#view.hover);
  }

  /** The data's whole x range, which zooming and panning stay within. */
  public extent(): Range | null {
    const { frame } = this.#model;
    return frame === null ? null : [frame.extentFrom, frame.extentTo];
  }

  /** The pointer over the plot, or null once it leaves. */
  public hoverAt(at: Point | null): void {
    this.#view.hover = at;
    this.schedule();
  }

  public setPanning(panning: boolean): void {
    this.#view.panning = panning;
    this.schedule();
  }

  /** Shows a brush being dragged, in axis positions, or none. */
  public brush(range: Range | null): void {
    this.#brushed = range;
    this.schedule();
  }

  /** The brush let go: it snaps to what it selects, and names the filters selecting it. */
  public brushDone(): void {
    const { frame, chart } = this.#model;
    const result =
      this.#brushed === null || frame === null || chart === null
        ? null
        : brushFilters(frame, {
            column: chart.x,
            hidden: hiddenLabels(chart, frame),
            range: this.#brushed,
          });
    this.brush(result?.range ?? null);
    this.#host.host?.brushed(result?.filters ?? null);
  }

  /** Drops the brush, and says so. Returns whether there was one. */
  public clearBrush(): boolean {
    const had = this.#brushed !== null;
    this.brush(null);
    this.#host.host?.brushed(null);
    return had;
  }

  /** Selects the group of the bar or slice clicked, or clears the selection on a second click or a click elsewhere. */
  public pick(at: Point): void {
    const selection = this.#model.pick(this.model(), at);
    if (selection !== undefined) {
      this.#host.host?.selected(selection);
    }
  }

  readonly #changeLayout = (next: Layout): void => {
    this.setLayout(next);
    this.#host.host?.layoutChange(next);
  };

  /** Draws in `elements`, follows their sizes, and listens to the plot, until the returned function is called. */
  #attach(elements: AttachedElements): () => void {
    this.#measurer = new TextMeasurer(elements.canvas.ownerDocument);
    this.#view.attach(elements, new ChartOverlay(elements), () => {
      this.schedule();
    });
    const detachPointer = new ChartPointer(this, elements.plot).attach();
    const observer = new ResizeObserver(() => {
      this.#host.resized(sizeOf(elements.plot), sizeOf(elements.root));
    });
    observer.observe(elements.root);
    observer.observe(elements.plot);
    this.#readTheme();
    this.#model.changed();
    return (): void => {
      detachPointer();
      observer.disconnect();
      this.zoom.dispose();
      this.#view.detach();
      if (this.#frameRequest !== null) {
        cancelAnimationFrame(this.#frameRequest);
        this.#frameRequest = null;
      }
    };
  }

  #readTheme(): void {
    const canvas = this.parts.get("canvas");
    if (canvas !== null && this.#readTokens !== null) {
      const tokens = this.#readTokens(canvas);
      this.#measurer?.fontLoaded(tokens.theme.fontLoaded);
      this.#model.setTheme(tokens.theme, tokens.colors);
    }
  }

  #ask(range: Range | null): void {
    const { width, height } = this.#model.size;
    if (width > 0 && height > 0) {
      this.#handle?.setChartWindow({ height, width, ...(range === null ? {} : { x: range }) });
    }
  }
}

export { ChartScene };
export type { ChartSelection, SceneElements, SceneHost };
