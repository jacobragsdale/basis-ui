/* Board's props and the types they take. A board's column and lane ids are type parameters, inferred from its
 * `columns` and `lanes`, so an item in a column the board does not have fails to compile, and `onMove` and `canMove`
 * hand the app its own ids: on a board without lanes, a move's lane is `undefined`. Columns typed `string`, as a board
 * whose columns come from data has, take any item. */

import type { ReactNode } from "react";

import type { BoardItem, BoardMove } from "./board-model.ts";

/** One column of the board, such as a state. */
interface BoardColumn<TColumn extends string = string> {
  /** The column's key, which each item's `column` names. */
  readonly id: TColumn;
  /** The column's heading. */
  readonly title: string;
  /** What the heading shows beside the title, such as a count or a limit. */
  readonly aside?: ReactNode;
}

/** One lane across the columns, such as a person. */
interface BoardLane<TLane extends string = string> {
  /** The lane's key, which each item's `lane` names. */
  readonly id: TLane;
  /** The lane's name, for the menu, the cells' accessible names and what a move says. */
  readonly title: string;
  /** What the lane's header shows, its title unless set, such as a name with figures under it. */
  readonly header?: ReactNode;
}

/** The lanes an item may name: the board's, or any on a board without lanes, which shows no item's lane. */
type ItemLane<TLane extends string> = [TLane] extends [never] ? string : TLane;

interface BoardProps<
  TItem extends BoardItem<TColumn, ItemLane<TLane>>,
  TColumn extends string = string,
  TLane extends string = string,
> {
  /** The board's name, such as "Work items". */
  readonly "aria-label": string;
  /** The columns, left to right. Their ids are the only columns an item may name. */
  readonly columns: readonly BoardColumn<TColumn>[];
  /** The lanes, top to bottom; a board without lanes is one row of cells. */
  readonly lanes?: readonly BoardLane<TLane>[] | undefined;
  /** The cards, in the order each cell lists them. An item whose column or lane is not on the board is not shown. */
  readonly items: readonly TItem[];
  /** What a card shows. It runs again only for a card whose item, focus, selection or drag changed, so keep it
   * stable, as the React Compiler makes a function that captures nothing new. */
  readonly renderCard: (item: TItem) => ReactNode;
  /** A card's short name, such as its id and title, which its "Move to" menu, a drag and what a move says are named
   * by. The card's own accessible name is its text. */
  readonly cardLabel: (item: TItem) => string;
  /** Moves a card to another cell; without it the board is read only. The board says the move, and puts the focus
   * on the card, once the card is drawn in its new cell. */
  readonly onMove?:
    | ((item: TItem, to: BoardMove<NoInfer<TColumn>, NoInfer<TLane>>) => void)
    | undefined;
  /** Whether a card may go to a cell: `true`, or `false` or a sentence saying why not, which the board says when a
   * drag or a key is refused. A refused cell takes no drop and is left out of the menu. Every cell unless set. */
  readonly canMove?:
    | ((item: TItem, to: BoardMove<NoInfer<TColumn>, NoInfer<TLane>>) => boolean | string)
    | undefined;
  /** The card chosen, by id, which is drawn as selected. */
  readonly selected?: string | undefined;
  /** Called when a card is chosen: clicked, or Space on it. */
  readonly onSelect?: ((item: TItem) => void) | undefined;
  /** Called when a card is opened: Enter on it, or a double click. */
  readonly onOpen?: ((item: TItem) => void) | undefined;
  /** What an empty cell says; nothing unless set. */
  readonly empty?:
    | ((
        column: BoardColumn<NoInfer<TColumn>>,
        lane: BoardLane<NoInfer<TLane>> | undefined,
      ) => ReactNode)
    | undefined;
  /** Places the board, as with `flex-1`; its look is fixed. */
  readonly className?: string | undefined;
}

export type { BoardColumn, BoardLane, BoardProps, ItemLane };
