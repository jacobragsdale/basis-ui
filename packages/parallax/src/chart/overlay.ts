/* The parts drawn over a chart's canvas that follow the pointer: the crosshair and its tooltip, the brushed band, and
 * a measurement's band and card. React renders them once; these write their places and the tooltip's rows straight
 * to the DOM, so a pointer moving at 60 frames a second renders nothing. */

import type { Rect } from "./model-types.ts";
import type { PlacedReading } from "./reading.ts";

/** The elements over the canvas that the overlay moves. */
interface OverlayElements {
  readonly crosshair: HTMLElement;
  readonly tip: HTMLElement;
  readonly band: HTMLElement;
  readonly measureBand: HTMLElement;
}

/** A tooltip row's classes: the series' key, its value, and its label. */
const rowClasses = "flex items-center gap-1.5 tabular-nums";
const keyClasses = "inline-block h-0.5 w-2.5 bg-(--key)";
const labelClasses = "text-muted-foreground";
const titleClasses = "mb-0.5 text-muted-foreground";

function pixels(value: number): string {
  return `${String(value)}px`;
}

/** The style values the overlay last wrote, by element and property, so that it writes only those that change: every
 * write makes the browser work out the page's styles again, and the pointer moves at 60 frames a second. */
const written = new WeakMap<HTMLElement, Map<string, string>>();

/** Sets `target`'s style properties that changed since the overlay last set them. */
function setStyle(target: HTMLElement, values: Readonly<Record<string, string>>): void {
  const known = written.get(target) ?? new Map<string, string>();
  written.set(target, known);
  for (const [name, value] of Object.entries(values)) {
    if (known.get(name) !== value) {
      known.set(name, value);
      target.style.setProperty(name, value);
    }
  }
}

/** Shows `target`, or hides it, if it does not already. */
function show(target: HTMLElement, shown: boolean): void {
  if (target.hidden === shown) {
    Object.assign(target, { hidden: !shown });
  }
}

/** Sets `target`'s text, if it changed. */
function setText(target: HTMLElement, text: string): void {
  if (target.textContent !== text) {
    Object.assign(target, { textContent: text });
  }
}

/** Places `element` over `rect`, or hides it for null. Placing by `left` and `top`, not a transform, keeps a 1-pixel
 * crosshair on whole device pixels, as layout snaps a box and a transform would not. */
function place(target: HTMLElement, rect: Rect | null): void {
  show(target, rect !== null);
  if (rect !== null) {
    setStyle(target, {
      height: pixels(rect.height),
      left: pixels(rect.x),
      top: pixels(rect.y),
      width: pixels(rect.width),
    });
  }
}

/** An element of `tag`, with `classes`, holding `text`. */
function element(
  document: Document,
  tag: string,
  { classes, text }: { readonly classes: string; readonly text: string },
): HTMLElement {
  const made = document.createElement(tag);
  made.className = classes;
  made.textContent = text;
  return made;
}

/** One row of a tooltip, kept to show any reading's row: the value leads, the label follows, the series' colour keys
 * it. */
interface TipLine {
  readonly line: HTMLElement;
  readonly key: HTMLElement;
  readonly value: HTMLElement;
  readonly label: HTMLElement;
}

function tipLine(document: Document): TipLine {
  const line = element(document, "div", { classes: rowClasses, text: "" });
  line.dataset["slot"] = "chart-tip-row";
  const key = element(document, "span", { classes: keyClasses, text: "" });
  const value = element(document, "strong", { classes: "", text: "" });
  const label = element(document, "span", { classes: labelClasses, text: "" });
  line.append(key, value, label);
  return { key, label, line, value };
}

/** Shows `row` in `line`, writing only what changed. */
function fill(line: TipLine, row: PlacedReading["rows"][number]): void {
  setStyle(line.key, { "--key": row.color ?? "transparent" });
  setText(line.value, row.value);
  setText(line.label, row.label);
}

/** The moving parts over one chart's canvas. */
class ChartOverlay {
  readonly #elements: OverlayElements;
  /** The tooltip's title and its rows, made once and kept: a reading's rows are written into them in place, and the
   * rows past a reading's are taken out of the tooltip, not made again. */
  #title: HTMLElement | null = null;
  readonly #lines: TipLine[] = [];
  #shownLines = 0;

  public constructor(elements: OverlayElements) {
    this.#elements = elements;
  }

  /** Shows a reading's crosshair and tooltip, or hides them for null. */
  public reading(reading: PlacedReading | null): void {
    const { crosshair, tip } = this.#elements;
    show(tip, reading !== null);
    show(crosshair, reading !== null && reading.crosshair !== null);
    if (reading === null) {
      return;
    }
    if (reading.crosshair !== null) {
      place(crosshair, { height: reading.height, width: 1, x: reading.crosshair, y: reading.top });
    }
    setStyle(tip, { left: pixels(reading.left), top: pixels(reading.tipTop) });
    this.#tipRows(reading);
  }

  /** Shows the brushed band, or hides it for null. */
  public band(rect: Rect | null): void {
    place(this.#elements.band, rect);
  }

  /** Shows a measurement's band, and places its card, or hides the band for null. */
  public measure(
    view: { readonly band: Rect; readonly card: { readonly x: number; readonly y: number } } | null,
    card: HTMLElement | null,
  ): void {
    place(this.#elements.measureBand, view?.band ?? null);
    if (view !== null && card !== null) {
      setStyle(card, { left: pixels(view.card.x), top: pixels(view.card.y) });
    }
  }

  /** Writes the reading's title and rows into the tooltip, in place. */
  #tipRows(reading: PlacedReading): void {
    const document = this.#elements.tip.ownerDocument;
    setText(this.#titleIn(document), reading.title);
    for (const [index, row] of reading.rows.entries()) {
      const line = this.#lines[index] ?? tipLine(document);
      this.#lines[index] = line;
      fill(line, row);
    }
    this.#showLines(reading.rows.length);
  }

  /** The tooltip's title, made and put in the tooltip the first time. */
  #titleIn(document: Document): HTMLElement {
    if (this.#title === null) {
      this.#title = element(document, "div", { classes: titleClasses, text: "" });
      this.#title.dataset["slot"] = "chart-tip-title";
      this.#elements.tip.replaceChildren(this.#title);
    }
    return this.#title;
  }

  /** Keeps the first `count` rows in the tooltip, in order, and takes the rest out. */
  #showLines(count: number): void {
    const { tip } = this.#elements;
    if (count > this.#shownLines) {
      tip.append(...this.#lines.slice(this.#shownLines, count).map(({ line }) => line));
    }
    for (const { line } of this.#lines.slice(count, this.#shownLines)) {
      line.remove();
    }
    this.#shownLines = count;
  }
}

export { ChartOverlay };
export type { OverlayElements };
