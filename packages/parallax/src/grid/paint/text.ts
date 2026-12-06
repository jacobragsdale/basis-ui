/* Text on a grid's canvas: widths measured once per font and kept, and a cell's text drawn within it, cut with an
 * ellipsis, or `###` for a number too wide, as Excel shows it, behind the marks of a search's matches. */

import type { Ranges } from "#grid/filters.ts";

import { fillRect } from "./canvas.ts";

/** Past this many texts in one font, the cache starts again rather than grow without bound. */
const cachedTexts = 50_000;
/** How much shorter than a row a search's mark is, so it sits inside the row. */
const markInset = 6;
const noMarks: Ranges = [];

/** Text widths, measured in the font and letter spacing the context was last given here, and kept by both. Setting a
 * canvas's font and letter spacing makes the browser parse them as CSS, so `use` sets them only when they change from
 * what it last set on the same context: a cell drawn in the font already set costs nothing. A canvas resized, or a
 * context restored past a font set inside its save, loses what was set, so a draw or a measurement starts with `forget`,
 * and a font set inside a save is set back before its restore. */
class TextWidths {
  readonly #widths = new Map<string, Map<string, number>>();
  #font = "";
  /** The letter spacing every font is set with, as the canvas's `letterSpacing` takes it. */
  #tracking = "0px";
  /** The context whose font and letter spacing were last set here, and the widths in them: null when not known. */
  #context: CanvasRenderingContext2D | null = null;
  #set: { readonly font: string; readonly tracking: string } | null = null;
  #active: Map<string, number> | null = null;

  /** Sets the letter spacing the fonts `use` sets then take: the theme's, so digits on the canvas are as wide as the
   * DOM's text of the same size, which has it. Returns these widths. */
  public track(tracking: string): this {
    if (tracking !== this.#tracking) {
      this.#tracking = tracking;
      this.#active = null;
    }
    return this;
  }

  /** Forgets what was set on the context, so the next `use` sets it: a resized canvas has its default font again. */
  public forget(): this {
    this.#context = null;
    this.#set = null;
    return this;
  }

  /** Sets the context's font, with the letter spacing `track` set, which `measure` then measures in. Either is set only
   * where it differs from what was last set on this context. */
  public use(context: CanvasRenderingContext2D, font: string): void {
    this.#setOn(context, font);
    if (font !== this.#font) {
      this.#font = font;
      this.#active = null;
    }
  }

  /** The font last set. */
  public get font(): string {
    return this.#font;
  }

  /** The width of `text` in the font last set. */
  public measure(context: CanvasRenderingContext2D, text: string): number {
    this.#active ??= this.#inFont();
    const widths = this.#active;
    const known = widths.get(text);
    if (known !== undefined) {
      return known;
    }
    const { width } = context.measureText(text);
    if (widths.size > cachedTexts) {
      widths.clear();
    }
    widths.set(text, width);
    return width;
  }

  /** Forgets every width, as when the font changes. */
  public clear(): void {
    this.#widths.clear();
    this.#active = null;
  }

  /** Sets `font` and the letter spacing on `context` where they differ from what was last set on it. */
  #setOn(context: CanvasRenderingContext2D, font: string): void {
    const set = context === this.#context ? this.#set : null;
    const tracking = this.#tracking;
    if (set?.font !== font) {
      Object.assign(context, { font });
    }
    if (set?.tracking !== tracking) {
      Object.assign(context, { letterSpacing: tracking });
    }
    this.#context = context;
    this.#set = set?.font === font && set.tracking === tracking ? set : { font, tracking };
  }

  #inFont(): Map<string, number> {
    const key = `${this.#font} ${this.#tracking}`;
    const known = this.#widths.get(key);
    if (known !== undefined) {
      return known;
    }
    const widths = new Map<string, number>();
    this.#widths.set(key, widths);
    return widths;
  }
}

/** What text is drawn with: the context and the device pixels of one of its CSS pixels, which marks snap to, its
 * widths, a cell's padding and a row's height. */
interface Pen {
  readonly context: CanvasRenderingContext2D;
  readonly ratio: number;
  readonly widths: TextWidths;
  readonly padding: number;
  readonly rowPx: number;
}

/** A cell's text and where it goes: `y` is its middle; numbers align right and show `###` when too wide. */
interface CellText {
  readonly text: string;
  readonly x: number;
  readonly width: number;
  readonly y: number;
  readonly numeric: boolean;
  /** Ranges of the text to mark, as a search's matches, in `markColor`. */
  readonly marks?: Ranges;
  readonly markColor?: string;
}

/** Fills behind each range of the cell's marks within its first `shown` characters, drawn from its padding. */
function mark(pen: Pen, cell: CellText, shown: number): void {
  const { marks = noMarks, markColor = "", text, y } = cell;
  const { context, widths } = pen;
  const left = cell.x + pen.padding;
  const ink = context.fillStyle;
  const height = pen.rowPx - markInset;
  for (const [start, end] of marks.filter(([from]) => from < shown)) {
    const from = left + widths.measure(context, text.slice(0, start));
    const to = left + widths.measure(context, text.slice(0, Math.min(end, shown)));
    fillRect(pen, markColor, [from, y - height / 2, to - from, height]);
  }
  Object.assign(context, { fillStyle: ink });
}

/** Draws a number at the cell's right, or `###` when it does not fit; returns whether it did not. */
function rightText(pen: Pen, cell: CellText, measured: number): boolean {
  const { context, widths, padding } = pen;
  const fits = measured <= cell.width - 2 * padding;
  const shown = fits ? cell.text : "###";
  const width = fits ? measured : widths.measure(context, shown);
  context.fillText(shown, cell.x + cell.width - padding - width, cell.y);
  return !fits;
}

/** How many of a text's characters fit in `room` with an ellipsis after them, found by halves: a longer prefix is
 * never narrower, so a long text takes a few measurements rather than one for each character dropped. The text as a
 * whole is known not to fit. */
function fittingLength(pen: Pen, text: string, room: number): number {
  let fits = 0;
  let over = text.length;
  while (over - fits > 1) {
    const cut = Math.floor((fits + over) / 2);
    if (pen.widths.measure(pen.context, `${text.slice(0, cut)}…`) > room) {
      over = cut;
    } else {
      fits = cut;
    }
  }
  return fits;
}

/**
 * Draws text within a cell, behind its marks; returns `true` if it did not fit and was cut or replaced by `###`.
 */
function clipText(pen: Pen, cell: CellText): boolean {
  const { context, widths, padding } = pen;
  const measured = widths.measure(context, cell.text);
  if (cell.numeric) {
    return rightText(pen, cell, measured);
  }
  const fits = measured <= cell.width - 2 * padding;
  const cut = fits ? cell.text.length : fittingLength(pen, cell.text, cell.width - 2 * padding);
  if (cell.marks !== undefined && cell.marks.length > 0) {
    mark(pen, cell, cut);
  }
  context.fillText(fits ? cell.text : `${cell.text.slice(0, cut)}…`, cell.x + padding, cell.y);
  return !fits;
}

export { TextWidths, clipText };
export type { CellText, Pen };
