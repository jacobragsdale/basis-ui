/* What the board's parts read of its props: its cells, its columns and lanes, and its callbacks, with a move's column
 * and lane as plain strings. A move goes back into the board's own ids, found among its columns and lanes, before it
 * reaches `onMove` or `canMove`, so the app's callbacks are typed with its own ids and no cast is needed. */

import { verdict } from "./board-model.ts";
import type { BoardCell, BoardItem, BoardMove } from "./board-model.ts";
import type { BoardColumn, BoardLane, BoardProps, ItemLane } from "./board-props.ts";

/** What `canMove` said of a move. */
interface Verdict {
  readonly allowed: boolean;
  readonly reason: string | undefined;
}

/** What the board's parts need of its props, with the columns' and lanes' ids as plain strings. */
interface BoardSource<TItem extends BoardItem> {
  readonly columns: readonly { readonly id: string; readonly title: string }[];
  readonly lanes: readonly { readonly id: string; readonly title: string }[] | undefined;
  readonly cells: readonly BoardCell<TItem>[];
  readonly cardLabel: (item: TItem) => string;
  /** The DOM id of a card's body. */
  readonly cardId: (id: string) => string;
  readonly judge: (item: TItem, to: BoardMove) => Verdict;
  /** `onMove`, or `undefined` on a read-only board. */
  readonly move: ((item: TItem, to: BoardMove) => void) | undefined;
  readonly onSelect: ((item: TItem) => void) | undefined;
  readonly onOpen: ((item: TItem) => void) | undefined;
}

/** A move in the board's own ids, or `undefined` when its column or lane is not on the board. */
function ownMove<TColumn extends string, TLane extends string>(
  columns: readonly BoardColumn<TColumn>[],
  lanes: readonly BoardLane<TLane>[] | undefined,
  to: BoardMove,
): BoardMove<TColumn, TLane> | undefined {
  const column = columns.find((entry) => entry.id === to.column);
  const lane = lanes?.find((entry) => entry.id === to.lane);
  return column === undefined || (to.lane !== undefined && lane === undefined)
    ? undefined
    : { column: column.id, lane: lane?.id };
}

/** The board's props as its parts read them. */
function sourceOf<
  TItem extends BoardItem<TColumn, ItemLane<TLane>>,
  TColumn extends string,
  TLane extends string,
>(
  props: BoardProps<TItem, TColumn, TLane>,
  cells: readonly BoardCell<TItem>[],
  cardId: (id: string) => string,
): BoardSource<TItem> {
  const { columns, lanes, onMove, canMove } = props;
  return {
    cardId,
    cardLabel: props.cardLabel,
    cells,
    columns,
    judge: (item, to) => {
      const own = ownMove(columns, lanes, to);
      return own === undefined
        ? { allowed: false, reason: undefined }
        : verdict(canMove?.(item, own) ?? true);
    },
    lanes,
    move:
      onMove === undefined
        ? undefined
        : (item, to) => {
            const own = ownMove(columns, lanes, to);
            if (own !== undefined) {
              onMove(item, own);
            }
          },
    onOpen: props.onOpen,
    onSelect: props.onSelect,
  };
}

export { sourceOf };
export type { BoardSource, Verdict };
