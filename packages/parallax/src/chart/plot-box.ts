/* Where a chart's plot is on the page, for the pointer's events: its box is read when the pointer first needs it after
 * entering, after a press, a scroll of the page or a resize of the plot, rather than on every move. Reading it can make
 * the browser lay the page out, and each of several synced charts would read it on each move. A plot moved by the page
 * with none of these is read again once the pointer leaves and comes back, or presses. */

import type { Point } from "./model-types.ts";

/** A chart plot's box on the page, kept between pointer events. */
class PlotBox {
  readonly #plot: HTMLElement;
  #box: DOMRect | null = null;

  public constructor(plot: HTMLElement) {
    this.#plot = plot;
  }

  /** Forgets the box, which the next event reads again. */
  public forget(): void {
    this.#box = null;
  }

  /** Forgets the box whenever the page scrolls or the plot resizes, until `signal` aborts. */
  public watch(signal: AbortSignal): void {
    const moved = (): void => {
      this.forget();
    };
    globalThis.addEventListener("scroll", moved, { capture: true, passive: true, signal });
    if (typeof ResizeObserver !== "undefined") {
      const resized = new ResizeObserver(moved);
      resized.observe(this.#plot);
      signal.addEventListener("abort", () => {
        resized.disconnect();
      });
    }
  }

  /** Where `event` happened, from the plot's top left. */
  public local(event: MouseEvent): Point {
    this.#box ??= this.#plot.getBoundingClientRect();
    return { x: event.clientX - this.#box.left, y: event.clientY - this.#box.top };
  }
}

export { PlotBox };
