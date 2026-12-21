/* What React shows of a grid, as one snapshot that stays the same object until something in it changes, for
 * `useSyncExternalStore`: a frame that only scrolls the rows changes nothing in it, so it renders nothing. */

import { keys } from "@basis/ui/utils";

import type { ViewHandle } from "#engine/view.ts";
import type { Viewport } from "#engine/view-types.ts";
import type { FrameData } from "#frame/frame.ts";

import type { GridModel } from "./model.ts";
import { describeCell, describeRange, describeRows } from "./speech.ts";
import { SelectionReading } from "./summary.ts";
import type { Figure } from "./summary.ts";
import type { ActiveCell } from "./speech.ts";
import type { OpenMenu } from "./types.ts";

/** What React shows of a grid. */
interface GridSnapshot {
  /** The window the view opens with, once the grid knows its size and tokens; until then the view waits. */
  readonly opening: Viewport | null;
  /** The view's rows, or null before its first frame. */
  readonly totalRows: number | null;
  readonly totalColumns: number;
  /** The table load the screen shows, which an export must match. */
  readonly loadVersion: bigint | null;
  /** When the source was read, in microseconds since the epoch; 0 when the source gave no time. */
  readonly sourceAsOf: bigint | null;
  /** The totals row as text, for screen readers, which cannot read the canvas; null without totals. */
  readonly totalsText: string | null;
  readonly menu: OpenMenu | null;
  /** A short note for the status bar, such as the result of a copy or an export. */
  readonly message: string;
  /** Whether a dragged header is over the group panel. */
  readonly overPanel: boolean;
  /** The focused cell as screen readers read it, or null without a selection. */
  readonly active: ActiveCell | null;
  /** The selection's size, for screen readers, when it is more than one cell, or else how many rows are chosen. */
  readonly announcement: string;
  /** How many rows are chosen, or null when rows are not chosen. */
  readonly selectedRows: number | null;
  /** The status bar's reading of the numbers selected: their mean, extremes, sum and count; empty for none. */
  readonly reading: readonly Figure[];
  /** Why the grid cannot show rows, such as a container that gives it no height, as one line; null when it can. */
  readonly problem: string | null;
}

const first: GridSnapshot = {
  active: null,
  announcement: "",
  loadVersion: null,
  menu: null,
  message: "",
  opening: null,
  overPanel: false,
  problem: null,
  reading: [],
  selectedRows: null,
  sourceAsOf: null,
  totalColumns: 0,
  totalRows: null,
  totalsText: null,
};

/** Each total with its column's title, as a screen reader reads the totals row. */
function totalsText(frame: FrameData | null): string | null {
  const totals = frame?.totals ?? null;
  if (totals === null) {
    return null;
  }
  const parts = totals
    .filter((total) => total.text(0) !== "")
    .map((total) => `${total.title}: ${total.text(0)}`);
  return parts.length === 0 ? null : `Totals. ${parts.join("; ")}`;
}

/** The cell `next` describes, kept as `was` when it says the same, so the snapshot stays the same object. */
function sameCell(was: ActiveCell | null, next: ActiveCell): ActiveCell {
  return was !== null && keys(next).every((key) => was[key] === next[key]) ? was : next;
}

/** Whether two snapshots show the same. */
function same(one: GridSnapshot, other: GridSnapshot): boolean {
  return keys(one).every((key) => one[key] === other[key]);
}

/** What a snapshot is published from: the model, the window the view would open with, the id of its cells, and
 * whether the grid fills its container's height. */
interface Published {
  readonly model: GridModel;
  readonly opening: Viewport | null;
  readonly id: string;
  readonly fill: boolean;
}

/** Why a grid of `height` `fill` shows nothing in a container that gives it no height, and the fix. */
const noHeight =
  'ERROR The grid has no height, as its container gives it none: give the container a height, such as h-96 or flex-1 in a flex column, or pass the grid height="auto".';

/** Why a grid shows nothing in a page without its stylesheet, and the fix. */
const unstyled =
  'ERROR The grid is unstyled, as the page has no stylesheet with @basis/ui/analytics\'s classes, so its canvas would size the box it fills: import the app\'s src/styles.css, which imports "@basis/ui/analytics/styles.css" after "@basis/ui/styles.css", where the grid renders, in a page test as in main.tsx.';

/** Why the grid cannot show rows: in a page without its stylesheet, or, laid out with a width but no height, a grid
 * that fills its container never opens its view. One not laid out, as in a hidden tab, has neither, and waits. */
function problemOf(model: GridModel, fill: boolean): string | null {
  if (!model.styled) {
    return unstyled;
  }
  const { width, height } = model.area;
  return fill && width > 0 && height === 0 ? noHeight : null;
}

/** A grid's snapshots, and who listens for them. */
class Snapshots {
  readonly #listeners = new Set<() => void>();
  #current: GridSnapshot = first;
  /** The frame the totals' text was read from. */
  #frame: FrameData | null = null;
  /** What the last snapshot was published from, which a reading's fetched rows publish again. */
  #last: Published | null = null;
  /** The status bar's reading of the selected numbers, from `handle`'s rows when the frame lacks them. */
  readonly #reading: SelectionReading;

  public constructor(handle: () => ViewHandle | null) {
    this.#reading = new SelectionReading(handle, () => {
      if (this.#last !== null) {
        this.publish(this.#last.model, { ...this.#last, opening: null });
      }
    });
  }

  /** Drops a reading of the selection still waiting for rows, as when the grid lets go of its view. */
  public cancel(): void {
    this.#reading.cancel();
  }

  public get current(): GridSnapshot {
    return this.#current;
  }

  public subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Takes what the model now says, and the window the view would open with; the first such window stays. `id` names
   * the grid's cells for screen readers. */
  public publish(model: GridModel, { opening, id, fill }: Omit<Published, "model">): void {
    this.#last = { fill, id, model, opening };
    const reading = this.#reading.figures(model);
    const { frame } = model;
    const { selection } = model.interaction;
    const spoken = frame === this.#frame ? this.#current.totalsText : totalsText(frame);
    this.#frame = frame;
    const selectedRows = model.choice.select === null ? null : model.choice.count(model.totalRows);
    this.#replace({
      active:
        selection === null
          ? null
          : sameCell(this.#current.active, describeCell(model, { focus: selection.focus, id })),
      announcement: describeRange(selection) || describeRows(selectedRows),
      loadVersion: frame?.loadVersion ?? null,
      menu: model.interaction.menu,
      message: this.#current.message,
      opening: this.#current.opening ?? opening,
      overPanel: model.interaction.overPanel,
      problem: problemOf(model, fill),
      reading,
      selectedRows,
      sourceAsOf: frame?.sourceAsOfMicros ?? null,
      totalColumns: model.geometry.count,
      totalRows: frame?.totalRows ?? null,
      totalsText: spoken,
    });
  }

  /** Shows a short note in the status bar. */
  public say(message: string): void {
    this.#replace({ ...this.#current, message });
  }

  #replace(next: GridSnapshot): void {
    if (same(next, this.#current)) {
      return;
    }
    this.#current = next;
    for (const listener of this.#listeners) {
      listener();
    }
  }
}

export { Snapshots };
export type { GridSnapshot };
