/* Where a grid's scroll is and how large it is, read from the element. Reading its box makes the browser lay the page
 * out, so the box is read when the scroll resizes or the tokens change, and a scroll reads where it is scrolled to
 * alone, which lays nothing out. */

import { styledScroll } from "./dom.ts";
import type { GridModel } from "./model.ts";

/** How tall a horizontal scrollbar is until one shows and is measured: the widest a browser draws. */
const widestScrollbar = 14;

/** Reads a grid's scroll into its model's area. */
class AreaReader {
  /** The scroll's size inside its scrollbars, as its box was last read. */
  #box = { height: 0, width: 0 };
  #scrollbarPx = widestScrollbar;

  /** A horizontal scrollbar's height, as last measured, or the widest a browser draws until one shows. */
  public get scrollbarPx(): number {
    return this.#scrollbarPx;
  }

  /** Reads the area's size and scroll, and a horizontal scrollbar's height; returns whether the scroll moved. A scroll
   * no stylesheet places holds the canvas, which sized to it would grow it on every resize: it is then given no
   * height. */
  public box(scroll: HTMLElement, model: GridModel): boolean {
    const measured = Math.max(scroll.offsetHeight - scroll.clientHeight, 0);
    if (measured > 0) {
      this.#scrollbarPx = measured;
    }
    Object.assign(model, { styled: styledScroll(scroll) });
    this.#box = { height: scroll.clientHeight, width: scroll.clientWidth };
    return this.scroll(scroll, model);
  }

  /** Reads where the area is scrolled to, keeping the size its box was read at; returns whether the scroll moved. */
  public scroll(scroll: HTMLElement, model: GridModel): boolean {
    const was = model.area;
    const [scrollTop, scrollLeft] = [scroll.scrollTop, scroll.scrollLeft];
    Object.assign(model, {
      area: {
        height: model.styled ? this.#box.height : 0,
        scrollLeft,
        scrollTop,
        width: this.#box.width,
      },
    });
    return was.scrollTop !== scrollTop || was.scrollLeft !== scrollLeft;
  }
}

export { AreaReader };
