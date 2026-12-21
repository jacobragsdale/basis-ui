/* What changed in the layout and fields React gives the grid on a render: whether they changed at all, as their JSON
 * says, and whether the rows moved, which a change to how columns look alone does not do. A render that gives the
 * same layout object writes no JSON. */

import type { Layout } from "#layout/layout.ts";
import { withoutWidths } from "#layout/widths.ts";

import type { SourceField } from "./fields.ts";
import type { GridInputs } from "./types.ts";

/** What a layout's change changed: anything, and the rows a view shows or their order. */
interface Changed {
  readonly changed: boolean;
  readonly moved: boolean;
}

const unchanged: Changed = { changed: false, moved: false };

/** The parts of a layout that decide the rows a view shows and their order, as JSON: all but how its columns look,
 * their widths, the pinned columns, rich cells and rules. */
function rowOrderOf(layout: Layout | null): string | null {
  return layout === null
    ? null
    : JSON.stringify({ ...withoutWidths(layout), cells: null, pinned: null, rules: null });
}

/** Tells what changed from one render's layout and fields to the next. */
class InputChanges {
  #layout: Layout | null = null;
  #json: string | null = null;
  #order: string | null = null;
  #fields: readonly SourceField[] | null = null;

  /** Takes a render's layout and fields; returns what changed since the last render's. */
  public take(layout: Layout | null, fields: readonly SourceField[]): Changed {
    if (layout === this.#layout && fields === this.#fields) {
      return unchanged;
    }
    const json = layout === null ? null : JSON.stringify(layout);
    const changed = json !== this.#json || fields !== this.#fields;
    const order = changed ? rowOrderOf(layout) : this.#order;
    const moved = changed && (fields !== this.#fields || order !== this.#order);
    [this.#layout, this.#json, this.#order, this.#fields] = [layout, json, order, fields];
    return { changed, moved };
  }
}

/** Every input the grid takes. */
const inputKeys = [
  "change",
  "drill",
  "fields",
  "layout",
  "maxHeight",
  "measureMenus",
  "rowKey",
  "rowSelection",
] as const satisfies readonly (keyof GridInputs)[];

/** Whether two renders gave the grid the very same inputs, each one the same value or object. */
function sameInputs(one: GridInputs, other: GridInputs | null): boolean {
  return other !== null && inputKeys.every((key) => Object.is(one[key], other[key]));
}

export { InputChanges, sameInputs };
export type { Changed };
