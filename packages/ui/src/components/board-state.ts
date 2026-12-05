/* The board's state and the callbacks every card shares. The callbacks are made once, and read the board's latest
 * props and cells through a ref, so a card's props change only when its own item, focus, selection or drag does:
 * an arrow key draws the two cards the focus leaves and reaches, not the board. A move by a key or the menu puts the
 * focus on the card once it is drawn in its new cell, and every move is said in the board's status line. */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import { moveFocus, placeOfItem, sameKey, stepMove, whereText } from "./board-model.ts";
import type { BoardCell, BoardItem, BoardMove } from "./board-model.ts";
import type { BoardMenuState } from "./board-move-menu.tsx";
import type { BoardSource } from "./board-source.ts";

/** How a move was asked for: a key or the menu puts the focus on the moved card, a drag leaves it. */
type MoveBy = "drag" | "keys" | "menu";

/** A move asked of the app and not yet drawn. */
interface Pending {
  readonly id: string;
  readonly to: BoardMove;
  readonly text: string;
  readonly focus: boolean;
}

/** The body of the card with this id, which takes the focus. */
function cardBody(cardId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`#${CSS.escape(cardId)}`);
}

/** `value` as of the last render, for a callback made once. */
function useLatest<TValue>(value: TValue): { readonly current: TValue } {
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}

/** What the board says of a move it refused. */
function refusedText(name: string, where: string, reason: string | undefined): string {
  const text = `${name} was not moved to ${where}`;
  return reason === undefined ? text : `${text}: ${reason}`;
}

/** Whether the card a move asked for is in the cell it asked for. */
function arrived(cells: readonly BoardCell<BoardItem>[], asked: Pending): boolean {
  const cell = cells.find((candidate) => candidate.items.some((item) => item.id === asked.id));
  return cell !== undefined && sameKey({ column: cell.column.id, lane: cell.lane?.id }, asked.to);
}

/** The board's moves: each checked with `canMove`, refused aloud, or handed to `onMove`, and said, with the focus on
 * the card, once the card is drawn in its new cell. */
function useMoves<TItem extends BoardItem>(
  source: { readonly current: BoardSource<TItem> },
  cells: readonly BoardCell<TItem>[],
): {
  readonly status: string;
  readonly say: (text: string) => void;
  readonly tryMove: (item: TItem, to: BoardMove, by: MoveBy) => void;
} {
  const [status, setStatus] = useState("");
  const pending = useRef<Pending | undefined>(undefined);
  // Once the card is drawn in the cell the move asked for, says so, and puts the focus on it if the move asks.
  useEffect(() => {
    const asked = pending.current;
    if (asked !== undefined && arrived(cells, asked)) {
      pending.current = undefined;
      setStatus(asked.text);
      if (asked.focus) {
        cardBody(source.current.cardId(asked.id))?.focus();
      }
    }
  }, [cells, source]);
  const tryMove = (item: TItem, to: BoardMove, by: MoveBy): void => {
    const board = source.current;
    const name = board.cardLabel(item);
    const where = whereText(board, to);
    const { allowed, reason } = board.judge(item, to);
    if (!allowed) {
      setStatus(refusedText(name, where, reason));
      return;
    }
    pending.current = { focus: by !== "drag", id: item.id, text: `Moved ${name} to ${where}`, to };
    board.move?.(item, to);
  };
  return { say: setStatus, status, tryMove };
}

/** The board's focus: the card Tab reaches, the one last focused while it is on the board, else the chosen one, else
 * the first. */
function useFocus<TItem extends BoardItem>(
  cells: readonly BoardCell<TItem>[],
  places: ReadonlyMap<string, string>,
  selected: string | undefined,
): readonly [string | undefined, (id: string) => void] {
  const [own, setOwn] = useState<string | undefined>(selected);
  const first = cells.find((cell) => cell.items.length > 0)?.items[0]?.id;
  const fallback = selected !== undefined && places.has(selected) ? selected : first;
  return [own !== undefined && places.has(own) ? own : fallback, setOwn];
}

/** The board's one menu: which card it is open for, and opening and closing it. */
function useMenu(): {
  readonly menu: BoardMenuState | undefined;
  readonly openMenu: (item: BoardItem, opener: HTMLElement, keyboard: boolean) => void;
  readonly closeMenu: () => void;
} {
  const [menu, setMenu] = useState<BoardMenuState | undefined>();
  return {
    closeMenu: () => {
      setMenu((before) => (before === undefined ? before : { ...before, open: false }));
    },
    menu,
    openMenu: (item, opener, keyboard) => {
      const anchor = opener.closest<HTMLElement>('[data-slot="board-card"]') ?? opener;
      setMenu({ anchor, id: item.id, keyboard, open: true, opener });
    },
  };
}

/** What the board's keys need, once made. */
interface KeyHandlers<TItem extends BoardItem> {
  readonly source: { readonly current: BoardSource<TItem> };
  readonly tryMove: (item: TItem, to: BoardMove, by: MoveBy) => void;
  readonly openMenu: (item: TItem, opener: HTMLElement, keyboard: boolean) => void;
}

const arrows = new Set(["ArrowDown", "ArrowLeft", "ArrowRight", "ArrowUp"]);

/** The context-menu key, or Shift+F10, as for any context menu, opens the card's menu on a board whose cards move. */
function menuKey<TItem extends BoardItem>(
  event: KeyboardEvent<HTMLElement>,
  item: TItem,
  handlers: KeyHandlers<TItem>,
): boolean {
  const opens = event.key === "ContextMenu" || (event.shiftKey && event.key === "F10");
  if (!opens || handlers.source.current.move === undefined) {
    return false;
  }
  handlers.openMenu(item, event.currentTarget, true);
  return true;
}

/** Ctrl with an arrow moves the card on a board whose cards move: Left and Right to the next column, Up and Down to
 * the next lane. */
function moveKey<TItem extends BoardItem>(
  event: KeyboardEvent<HTMLElement>,
  item: TItem,
  handlers: KeyHandlers<TItem>,
): boolean {
  const board = handlers.source.current;
  if (!event.ctrlKey || !arrows.has(event.key) || board.move === undefined) {
    return false;
  }
  const to = stepMove(board, placeOfItem(item, board.lanes !== undefined), event.key);
  if (to !== undefined) {
    handlers.tryMove(item, to, "keys");
  }
  return true;
}

/** Enter opens the card and Space chooses it. */
function actionKey<TItem extends BoardItem>(
  event: KeyboardEvent<HTMLElement>,
  item: TItem,
  handlers: KeyHandlers<TItem>,
): boolean {
  const board = handlers.source.current;
  if (event.key === "Enter") {
    board.onOpen?.(item);
    return true;
  }
  if (event.key === " ") {
    board.onSelect?.(item);
    return true;
  }
  return false;
}

/** The arrows, Home and End move the focus to another card. */
function focusKey<TItem extends BoardItem>(
  event: KeyboardEvent<HTMLElement>,
  item: TItem,
  handlers: KeyHandlers<TItem>,
): boolean {
  const board = handlers.source.current;
  const next = moveFocus(board.cells, item.id, event.key);
  if (next === undefined) {
    return false;
  }
  cardBody(board.cardId(next))?.focus();
  return true;
}

/** What the keys do on a card: see Board. */
function onCardKey<TItem extends BoardItem>(
  event: KeyboardEvent<HTMLElement>,
  item: TItem,
  handlers: KeyHandlers<TItem>,
): void {
  if (
    menuKey(event, item, handlers) ||
    moveKey(event, item, handlers) ||
    actionKey(event, item, handlers) ||
    focusKey(event, item, handlers)
  ) {
    event.preventDefault();
  }
}

export { cardBody, onCardKey, refusedText, useFocus, useLatest, useMenu, useMoves };
export type { KeyHandlers, MoveBy };
