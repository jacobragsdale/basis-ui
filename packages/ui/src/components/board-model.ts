/* The board's cells, and where the arrow keys take the focus among their cards: Up and Down within a cell, Left and
 * Right to the same place in the next cell along the row that holds a card, and Home and End to a cell's ends. With
 * lanes, Up from a cell's first card and Down from its last go to the nearest cell above or below that holds one.
 * Ctrl with an arrow moves the card itself: Left and Right to the next column, Up and Down to the next lane. */

import type { ReactNode } from "react";

/** What a board shows of an item: its id and the cell it is in. `TColumn` and `TLane` are the board's ids, so an
 * item whose column is not on the board does not compile. */
interface BoardItem<TColumn extends string = string, TLane extends string = string> {
  readonly id: string;
  /** The column the item is in. */
  readonly column: TColumn;
  /** The lane it is in, on a board with lanes. */
  readonly lane?: TLane | undefined;
  /** A heading the cell draws above the first card of each run of cards that share it, such as "On hold". */
  readonly section?: string | undefined;
}

/** A cell's address, which a card is moved to: its column, and its lane on a board with lanes. */
interface BoardMove<TColumn extends string = string, TLane extends string = string> {
  /** The column the card goes to. */
  readonly column: TColumn;
  /** The lane it goes to on a board with lanes, its own unless the move changes it; `undefined` without lanes. */
  readonly lane: TLane | undefined;
}

interface CellColumn {
  readonly id: string;
  readonly title: string;
  readonly aside?: ReactNode;
}

interface CellLane {
  readonly id: string;
  readonly title: string;
  readonly header?: ReactNode;
}

/** One cell: a column in a lane, and the items in it, in the order given. */
interface BoardCell<
  TItem extends BoardItem,
  TColumnEntry extends CellColumn = CellColumn,
  TLaneEntry extends CellLane = CellLane,
> {
  /** The cell's key among the board's cells: its column's and lane's ids. */
  readonly name: string;
  readonly column: TColumnEntry;
  readonly lane: TLaneEntry | undefined;
  readonly items: readonly TItem[];
}

function cellName(column: string, lane: string | undefined): string {
  return `${column}\u0000${lane ?? ""}`;
}

/** The items of each cell, by the cell's name, in the order given. */
function bucketsOf<TItem extends BoardItem>(
  items: readonly TItem[],
  withLanes: boolean,
): ReadonlyMap<string, readonly TItem[]> {
  const buckets = new Map<string, TItem[]>();
  for (const item of items) {
    const name = cellName(item.column, withLanes ? item.lane : undefined);
    const bucket = buckets.get(name);
    if (bucket === undefined) {
      buckets.set(name, [item]);
    } else {
      bucket.push(item);
    }
  }
  return buckets;
}

/** The cells, lane by lane and column by column, each with its items. An item whose column or lane is not on the
 * board is in no cell. */
function cellsOf<
  TItem extends BoardItem,
  TColumnEntry extends CellColumn,
  TLaneEntry extends CellLane,
>(
  columns: readonly TColumnEntry[],
  lanes: readonly TLaneEntry[] | undefined,
  items: readonly TItem[],
): readonly BoardCell<TItem, TColumnEntry, TLaneEntry>[] {
  const buckets = bucketsOf(items, lanes !== undefined);
  const rows: readonly (TLaneEntry | undefined)[] = lanes ?? [undefined];
  return rows.flatMap((lane) =>
    columns.map((column) => {
      const name = cellName(column.id, lane?.id);
      return { column, items: buckets.get(name) ?? [], lane, name };
    }),
  );
}

/** The name of the cell each card is in, by the card's id. */
function placesOf(cells: readonly BoardCell<BoardItem>[]): ReadonlyMap<string, string> {
  return new Map(cells.flatMap((cell) => cell.items.map((item) => [item.id, cell.name] as const)));
}

/** Where the focus is: the cell's index, the card's index in it, and the board's width in columns. */
interface Place<TItem extends BoardItem> {
  readonly cells: readonly BoardCell<TItem>[];
  readonly at: number;
  readonly index: number;
  readonly width: number;
}

function placeOf<TItem extends BoardItem>(
  cells: readonly BoardCell<TItem>[],
  focused: string | undefined,
): Place<TItem> | undefined {
  const width = new Set(cells.map((cell) => cell.column.id)).size;
  const at = cells.findIndex((cell) => cell.items.some((item) => item.id === focused));
  const index = cells[at]?.items.findIndex((item) => item.id === focused) ?? -1;
  return at === -1 || width === 0 ? undefined : { at, cells, index, width };
}

/** The card at `position` in a cell, or its last when the cell is shorter. */
function cardAt<TItem extends BoardItem>(
  cell: BoardCell<TItem>,
  position: number,
): string | undefined {
  return cell.items[Math.min(position, cell.items.length - 1)]?.id;
}

/** The next cell along the row, left or right, that holds a card: the card at the same place, or its last. */
function across<TItem extends BoardItem>(
  place: Place<TItem>,
  direction: 1 | -1,
): string | undefined {
  const row = Math.floor(place.at / place.width);
  for (
    let next = place.at + direction;
    Math.floor(next / place.width) === row && next >= 0;
    next += direction
  ) {
    const cell = place.cells[next];
    if (cell !== undefined && cell.items.length > 0) {
      return cardAt(cell, place.index);
    }
  }
  return undefined;
}

/** The nearest cell up or down the column that holds a card: its last card going up, its first going down. */
function along<TItem extends BoardItem>(
  place: Place<TItem>,
  direction: 1 | -1,
): string | undefined {
  for (let next = place.at + direction * place.width; next >= 0; next += direction * place.width) {
    const cell = place.cells[next];
    if (cell === undefined) {
      return undefined;
    }
    if (cell.items.length > 0) {
      return direction === 1 ? cell.items[0]?.id : cell.items.at(-1)?.id;
    }
  }
  return undefined;
}

/** What each key does from a place. */
const moves: Readonly<
  Record<string, <TItem extends BoardItem>(place: Place<TItem>) => string | undefined>
> = {
  ArrowDown: (place) => place.cells[place.at]?.items[place.index + 1]?.id ?? along(place, 1),
  ArrowLeft: (place) => across(place, -1),
  ArrowRight: (place) => across(place, 1),
  ArrowUp: (place) =>
    place.index > 0 ? place.cells[place.at]?.items[place.index - 1]?.id : along(place, -1),
  End: (place) => place.cells[place.at]?.items.at(-1)?.id,
  Home: (place) => place.cells[place.at]?.items[0]?.id,
};

/** The card the key moves the focus to from `focused`, or `undefined` when the key does not move it. */
function moveFocus<TItem extends BoardItem>(
  cells: readonly BoardCell<TItem>[],
  focused: string | undefined,
  key: string,
): string | undefined {
  const place = placeOf(cells, focused);
  const move = Object.hasOwn(moves, key) ? moves[key] : undefined;
  return place === undefined || move === undefined ? undefined : move(place);
}

/** The id `step` places from `id` in `ids`, or `undefined` past either end or when `id` is not among them. */
function stepFrom(
  ids: readonly { readonly id: string }[],
  id: string | undefined,
  step: 1 | -1,
): string | undefined {
  const index = ids.findIndex((entry) => entry.id === id);
  return index === -1 ? undefined : ids[index + step]?.id;
}

/** Where Ctrl with an arrow moves a card from `at`: Left and Right to the next column, and on a board with lanes Up
 * and Down to the next lane; `undefined` at the board's edge or for any other key. */
function stepMove(
  board: {
    readonly columns: readonly CellColumn[];
    readonly lanes: readonly CellLane[] | undefined;
  },
  at: BoardMove,
  key: string,
): BoardMove | undefined {
  const step = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const column = stepFrom(board.columns, at.column, step);
    return column === undefined ? undefined : { ...at, column };
  }
  if ((key === "ArrowUp" || key === "ArrowDown") && board.lanes !== undefined) {
    const lane = stepFrom(board.lanes, at.lane, step);
    return lane === undefined ? undefined : { ...at, lane };
  }
  return undefined;
}

function sameKey(left: BoardMove | undefined, right: BoardMove): boolean {
  return left !== undefined && left.column === right.column && left.lane === right.lane;
}

/** Where an item is, as a move's address. */
function placeOfItem(item: BoardItem, withLanes: boolean): BoardMove {
  return { column: item.column, lane: withLanes ? item.lane : undefined };
}

/** What `canMove` answered: whether the move may go ahead, and why not when it gave a reason. */
function verdict(answer: boolean | string): {
  readonly allowed: boolean;
  readonly reason: string | undefined;
} {
  if (typeof answer === "string") {
    return { allowed: false, reason: answer === "" ? undefined : answer };
  }
  return { allowed: answer, reason: undefined };
}

/** A cell in words: its column, then its lane on a board with lanes, as "Doing in Blake". */
function whereText(
  board: {
    readonly columns: readonly CellColumn[];
    readonly lanes: readonly CellLane[] | undefined;
  },
  to: BoardMove,
): string {
  const column = board.columns.find((entry) => entry.id === to.column)?.title ?? to.column;
  const lane = board.lanes?.find((entry) => entry.id === to.lane)?.title;
  return lane === undefined ? column : `${column} in ${lane}`;
}

export {
  cellName,
  cellsOf,
  moveFocus,
  placeOfItem,
  placesOf,
  sameKey,
  stepMove,
  verdict,
  whereText,
  type BoardCell,
  type BoardItem,
  type BoardMove,
};
