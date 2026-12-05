/* The board's drag and drop, on the browser's own events: a card carries itself as the drag, a cell that would take it
 * says so on dragover and is marked while the card is over it, and a drop moves the card through `onMove`. A cell the
 * card is in, or one `canMove` refuses, takes nothing, so the browser shows the drag as refused there; a card let go
 * over a refused cell is said not to have moved, with `canMove`'s reason. The handlers are made once and read the
 * board through a ref, so a drag over the board draws only the cells it enters and leaves. */

import { useRef, useState } from "react";
import type { Dispatch, DragEvent, SetStateAction } from "react";

import { placeOfItem, sameKey, whereText } from "./board-model.ts";
import type { BoardItem, BoardMove } from "./board-model.ts";
import type { BoardSource } from "./board-source.ts";
import { refusedText } from "./board-state.ts";
import type { MoveBy } from "./board-state.ts";

const dragType = "application/x-basis-board-card";

/** The card being dragged, and the cell under it that would take it. */
interface Dragging {
  readonly id: string;
  readonly over: BoardMove | undefined;
}

/** What a card and a cell do in a drag, made once for the board. */
interface BoardDragHandlers<TItem extends BoardItem> {
  readonly start: (event: DragEvent<HTMLElement>, item: TItem) => void;
  readonly end: () => void;
  readonly over: (event: DragEvent<HTMLElement>, to: BoardMove) => void;
  readonly leave: (event: DragEvent<HTMLElement>) => void;
  readonly drop: (event: DragEvent<HTMLElement>, to: BoardMove) => void;
}

/** Whether a drag left an element for something outside it, rather than for one of its children. */
function leftFor(event: DragEvent<HTMLElement>): boolean {
  const next = event.relatedTarget;
  return !(next instanceof Node && event.currentTarget.contains(next));
}

/** What the handlers keep between events: the card in hand, the refused cell under it, and how to say so. */
interface DragState<TItem extends BoardItem> {
  readonly source: { readonly current: BoardSource<TItem> };
  readonly dragged: { current: TItem | undefined };
  /** The refused cell the card is over, and `canMove`'s reason. */
  readonly refused: { current: { readonly to: BoardMove; readonly text: string } | undefined };
  readonly setDragging: Dispatch<SetStateAction<Dragging | undefined>>;
  readonly tryMove: (item: TItem, to: BoardMove, by: MoveBy) => void;
  readonly say: (text: string) => void;
}

function hover<TItem extends BoardItem>(state: DragState<TItem>, to?: BoardMove): void {
  state.setDragging((before) =>
    before === undefined || before.over === to || (to !== undefined && sameKey(before.over, to))
      ? before
      : { ...before, over: to },
  );
}

/** Whether the card in hand may be dropped on `to`, and remembers why not when `canMove` refuses it. */
function accepts<TItem extends BoardItem>(state: DragState<TItem>, to: BoardMove): boolean {
  const item = state.dragged.current;
  const board = state.source.current;
  if (item === undefined || sameKey(placeOfItem(item, board.lanes !== undefined), to)) {
    return false;
  }
  const { allowed, reason } = board.judge(item, to);
  if (!allowed && !sameKey(state.refused.current?.to, to)) {
    const text = refusedText(board.cardLabel(item), whereText(board, to), reason);
    state.refused.current = { text, to };
  }
  return allowed;
}

function end<TItem extends BoardItem>(state: DragState<TItem>): void {
  const refused = state.refused.current;
  if (refused !== undefined) {
    state.say(refused.text);
  }
  state.dragged.current = undefined;
  state.refused.current = undefined;
  state.setDragging(undefined);
}

function dropOn<TItem extends BoardItem>(
  state: DragState<TItem>,
  event: DragEvent<HTMLElement>,
  to: BoardMove,
): void {
  const item = state.dragged.current;
  if (item !== undefined && accepts(state, to)) {
    event.preventDefault();
    state.refused.current = undefined;
    state.tryMove(item, to, "drag");
  }
}

function leave<TItem extends BoardItem>(
  state: DragState<TItem>,
  event: DragEvent<HTMLElement>,
): void {
  if (leftFor(event)) {
    hover(state);
    // A drag let go over a refused cell leaves it for nothing; one that moved on leaves it for another element.
    if (event.relatedTarget !== null) {
      state.refused.current = undefined;
    }
  }
}

function over<TItem extends BoardItem>(
  state: DragState<TItem>,
  event: DragEvent<HTMLElement>,
  to: BoardMove,
): void {
  if (accepts(state, to)) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    state.refused.current = undefined;
    hover(state, to);
  }
}

function start<TItem extends BoardItem>(
  state: DragState<TItem>,
  event: DragEvent<HTMLElement>,
  item: TItem,
): void {
  state.dragged.current = item;
  state.refused.current = undefined;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData(dragType, item.id);
  event.dataTransfer.setData("text/plain", state.source.current.cardLabel(item));
  state.setDragging({ id: item.id, over: undefined });
}

/** The board's drag: the card being dragged and the cell under it, and the handlers, made once. */
function useBoardDrag<TItem extends BoardItem>(
  source: { readonly current: BoardSource<TItem> },
  tryMove: (item: TItem, to: BoardMove, by: MoveBy) => void,
  say: (text: string) => void,
): { readonly dragging: Dragging | undefined; readonly drag: BoardDragHandlers<TItem> } {
  const [dragging, setDragging] = useState<Dragging | undefined>();
  const dragged = useRef<TItem | undefined>(undefined);
  const refused = useRef<{ readonly to: BoardMove; readonly text: string } | undefined>(undefined);
  // The state is gathered in each handler, as it runs, since React's rules keep a ref out of what a render reads.
  const state = (): DragState<TItem> => ({ dragged, refused, say, setDragging, source, tryMove });
  const drag: BoardDragHandlers<TItem> = {
    drop: (event, to) => {
      dropOn(state(), event, to);
    },
    end: () => {
      end(state());
    },
    leave: (event) => {
      leave(state(), event);
    },
    over: (event, to) => {
      over(state(), event, to);
    },
    start: (event, item) => {
      start(state(), event, item);
    },
  };
  return { drag, dragging };
}

export { useBoardDrag, type BoardDragHandlers, type Dragging };
