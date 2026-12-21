/* What a scene shows of its model, once an animation frame: the canvas when the model changed, the crosshair and
 * tooltip where the pointer is, the brush, the plot's cursor, and the words of its status line and text alternative. */

import { DevicePixels } from "#canvas/device-pixels.ts";

import { categoryAt } from "./interaction.ts";
import { asOfLine } from "./as-of.ts";
import type { ChartModel, LegendEntry, Point } from "./model-types.ts";
import type { ChartOverlay } from "./overlay.ts";
import type { Range } from "./range.ts";
import { placeReading, readingOf } from "./reading.ts";
import type { SceneModel } from "./scene-model.ts";
import { bandOf, flag, paintCanvas, writeText } from "./scene-paint.ts";
import type { SceneElements } from "./scene.ts";
import { hiddenLabels } from "./series-keys.ts";
import { chartSummary, chartWords } from "./summary.ts";
import type { ChartZoom } from "./zoom.ts";

/** What a render reads besides the model. */
interface RenderParts {
  readonly brush: Range | null;
  readonly zoom: ChartZoom;
}

/** A scene's view of its model on the page. */
class SceneView {
  /** The pointer over the plot, or null. */
  public hover: Point | null = null;
  /** Whether a drag is panning, which hides the tooltip. */
  public panning = false;
  /** The measurement's card, which React renders while a measurement shows. */
  public card: HTMLElement | null = null;
  readonly #model: SceneModel;
  #elements: SceneElements | null = null;
  #overlay: ChartOverlay | null = null;
  #device: DevicePixels | null = null;
  #painted: ChartModel | null = null;
  #dirty = true;
  #legendText = "[]";
  #legend: readonly LegendEntry[] | null = null;
  #described: { readonly model: ChartModel; readonly zoomed: boolean } | null = null;

  public constructor(model: SceneModel) {
    this.#model = model;
  }

  /** Shows the model in `elements`, calling `redraw` when the canvas must be painted again on new device pixels. */
  public attach(elements: SceneElements, overlay: ChartOverlay, redraw: () => void): void {
    [this.#elements, this.#overlay, this.#dirty, this.#described] = [elements, overlay, true, null];
    this.#device = new DevicePixels(elements.canvas, () => {
      this.#dirty = true;
      redraw();
    });
  }

  public detach(): void {
    this.#device?.dispose();
    [this.#elements, this.#overlay, this.#painted, this.#device] = [null, null, null, null];
  }

  /** The legend's entries if they changed since last taken, else null. */
  public takeLegend(): readonly LegendEntry[] | null {
    const legend = this.#legend;
    this.#legend = null;
    return legend;
  }

  /** Shows the model and everything over it. */
  public render(parts: RenderParts): void {
    const [elements, overlay] = [this.#elements, this.#overlay];
    if (elements === null || overlay === null) {
      return;
    }
    const model = this.#model.model(this.hover);
    this.#paint(elements.canvas, model);
    this.#over(model, parts);
    this.#cursor(elements.plot, model);
    this.#describe(parts);
  }

  /** Writes the words and notes the legend, of the model at rest: a pie's slice moved out under the pointer changes
   * neither, so a hover writes nothing. */
  #describe(parts: RenderParts): void {
    const resting = this.#model.resting();
    if (resting !== null && this.#undescribed(resting, parts.zoom.zoomed())) {
      this.#words(parts, resting);
      this.#noteLegend(resting);
    }
  }

  #undescribed(model: ChartModel, zoomed: boolean): boolean {
    const described = this.#described;
    if (described?.model === model && described.zoomed === zoomed) {
      return false;
    }
    this.#described = { model, zoomed };
    return true;
  }

  #paint(canvas: HTMLCanvasElement, model: ChartModel | null): void {
    const device = this.#device;
    const { theme } = this.#model;
    if (
      model !== null &&
      theme !== null &&
      device !== null &&
      (model !== this.#painted || this.#dirty)
    ) {
      paintCanvas(canvas, model, { device, theme });
      [this.#painted, this.#dirty] = [model, false];
    }
  }

  #over(model: ChartModel | null, parts: RenderParts): void {
    const overlay = this.#overlay;
    const scene = this.#model;
    if (overlay === null) {
      return;
    }
    const reading =
      model === null || this.panning
        ? null
        : readingOf({
            frame: scene.frame,
            hidden: scene.chart === null ? [] : hiddenLabels(scene.chart, scene.frame),
            hover: this.hover,
            model,
          });
    overlay.reading(
      reading === null || model === null ? null : placeReading(reading, model, this.hover),
    );
    overlay.band(bandOf(parts.brush, model));
  }

  #words(parts: RenderParts, model: ChartModel): void {
    const scene = this.#model;
    const { chart } = scene;
    if (chart === null) {
      return;
    }
    const input = {
      categories: scene.categories,
      chart,
      frame: scene.frame,
      refused: model.marks.length === 0 ? model.empty : null,
      zoomed: parts.zoom.zoomed(),
    };
    writeText(this.#elements?.summary ?? null, chartSummary(input));
    writeText(this.#elements?.words ?? null, chartWords(input));
    writeText(this.#elements?.asOf ?? null, asOfLine(scene.asOfMicros));
  }

  #cursor(plot: HTMLElement, model: ChartModel | null): void {
    const { hover } = this;
    const pickable =
      model !== null &&
      hover !== null &&
      model.x === null &&
      categoryAt(model, hover.x, hover.y) !== null;
    flag(plot, "panning", this.panning);
    flag(plot, "pick", pickable);
  }

  #noteLegend(model: ChartModel): void {
    const { legend } = model;
    const text = JSON.stringify(legend);
    if (text !== this.#legendText) {
      [this.#legendText, this.#legend] = [text, legend];
    }
  }
}

export { SceneView };
export type { RenderParts };
