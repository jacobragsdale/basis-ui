/* Board: cards in columns, and optionally in lanes across them, as a kanban board or a row-per-person board lays work
 * out. It is DOM, not canvas, so a card holds whatever the app renders, and it is built for a desktop with no GPU: no
 * motion, no shadow, `content-visibility` on each card, so a column of hundreds lays out only the cards in view, and
 * each card drawn again only when its own item, focus, selection or drag changes.
 *
 * A card moves three ways, all through `onMove`: dragged with the browser's own drag and drop onto another cell, by
 * Ctrl with an arrow key to the next column or lane, or by the board's "Move to" menu, which lists every column and,
 * with lanes, every lane. `canMove` refuses a cell, with a reason the board says. A board without `onMove` is read
 * only: nothing drags and no menu shows. The board is one tab stop: the focus is one card, the arrow keys move it
 * within a cell and across the columns, Home and End to a cell's ends, Enter opens the card and Space chooses it, and
 * the context-menu key or Shift+F10 opens its menu, whose button beside the card is in the tab order only on the card
 * that holds the focus. A move by a key or the menu leaves the focus on the moved card in its new cell, and every
 * move, or refusal, is said in a polite status line. */

import { cn } from "cn";
import { useId } from "react";
import type { ReactElement, ReactNode } from "react";

import { Cell } from "./board-cell.tsx";
import type { CardActions, CardView } from "./board-cell.tsx";
import { useBoardDrag } from "./board-drag.ts";
import type { Dragging } from "./board-drag.ts";
import { cellsOf, placeOfItem, placesOf, sameKey } from "./board-model.ts";
import type { BoardCell, BoardItem, BoardMove } from "./board-model.ts";
import { BoardMenu } from "./board-move-menu.tsx";
import type { BoardMenuState } from "./board-move-menu.tsx";
import type { BoardColumn, BoardLane, BoardProps, ItemLane } from "./board-props.ts";
import { sourceOf } from "./board-source.ts";
import type { BoardSource } from "./board-source.ts";
import { cardBody, onCardKey, useFocus, useLatest, useMenu, useMoves } from "./board-state.ts";
import type { KeyHandlers, MoveBy } from "./board-state.ts";

function Headings({
  columns,
  withLanes,
}: {
  readonly columns: readonly BoardColumn[];
  readonly withLanes: boolean;
}): ReactElement {
  return (
    <div className="contents" aria-hidden="true">
      {withLanes ? <div /> : null}
      {columns.map((column) => (
        <div
          key={column.id}
          data-slot="board-column-header"
          className="flex items-baseline gap-2 px-2 pb-1 text-xs font-medium text-muted-foreground"
        >
          <span className="truncate">{column.title}</span>
          {column.aside === undefined ? null : <span className="tabular-nums">{column.aside}</span>}
        </div>
      ))}
    </div>
  );
}

/** The board's columns as a CSS grid template: a lane header column first on a board with lanes. */
function template(columns: number, withLanes: boolean): string {
  const cells = `repeat(${String(columns)}, minmax(12rem, 1fr))`;
  return withLanes ? `minmax(8rem, 10rem) ${cells}` : cells;
}

/** A cell, after its lane's header when it is the first of a lane's row. */
function BoardRowPart({
  lane,
  children,
}: {
  readonly lane: BoardLane | undefined;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <>
      {lane === undefined ? null : (
        <div data-slot="board-lane-header" className="min-w-0 px-2 py-1 text-sm">
          {lane.header ?? lane.title}
        </div>
      )}
      {children}
    </>
  );
}

/** What each cell says while it is empty, by the cell's index: made again only when the cells or `empty` change. */
function emptiesOf<TColumnEntry extends BoardColumn, TLaneEntry extends BoardLane>(
  cells: readonly BoardCell<BoardItem, TColumnEntry, TLaneEntry>[],
  empty: ((column: TColumnEntry, lane: TLaneEntry | undefined) => ReactNode) | undefined,
): readonly ReactNode[] {
  return cells.map((cell): ReactNode =>
    cell.items.length === 0 ? empty?.(cell.column, cell.lane) : null,
  );
}

/** The card's id when it is in the cell named `cell`, else `undefined`, so only that cell's props change with it. */
function inCell(
  id: string | undefined,
  places: ReadonlyMap<string, string>,
  cell: string,
): string | undefined {
  return id !== undefined && places.get(id) === cell ? id : undefined;
}

/** What every card does, made once, and the board's one menu, which a card opens: each callback reads the board's
 * latest props as it runs. */
function useCardActions<TItem extends BoardItem>(
  latest: { readonly current: BoardSource<TItem> },
  parts: Pick<CardActions<TItem>, "drag" | "focus"> & Pick<KeyHandlers<TItem>, "tryMove">,
): ReturnType<typeof useMenu> & { readonly actions: CardActions<TItem> } {
  const { menu, openMenu, closeMenu } = useMenu();
  const { drag, focus, tryMove } = parts;
  const actions: CardActions<TItem> = {
    choose: (item) => latest.current.onSelect?.(item),
    drag,
    focus,
    key: (event, item) => {
      onCardKey(event, item, { openMenu, source: latest, tryMove });
    },
    open: (item) => latest.current.onOpen?.(item),
    openMenu,
  };
  return { actions, closeMenu, menu, openMenu };
}

/** The board's state, and the view every card shares. */
interface BoardState<TItem extends BoardItem> {
  readonly source: BoardSource<TItem>;
  readonly view: CardView<TItem>;
  /** The card that holds the board's focus. */
  readonly focused: string | undefined;
  readonly dragging: Dragging | undefined;
  readonly menu: BoardMenuState | undefined;
  readonly closeMenu: () => void;
  readonly status: string;
  readonly tryMove: (item: TItem, to: BoardMove, by: MoveBy) => void;
}

/** How the board names its cards' bodies in the DOM, so a key or a move can focus one. */
function useCardIds(): (id: string) => string {
  const prefix = useId();
  return (id) => `${prefix}-card-${id}`;
}

/** The board's state, and the view every card shares, whose callbacks are made once. */
function useBoard<
  TItem extends BoardItem<TColumn, ItemLane<TLane>>,
  TColumn extends string,
  TLane extends string,
>(
  props: BoardProps<TItem, TColumn, TLane>,
  cells: readonly BoardCell<TItem>[],
  places: ReadonlyMap<string, string>,
): BoardState<TItem> {
  const cardId = useCardIds();
  const source = sourceOf(props, cells, cardId);
  const latest = useLatest(source);
  const { status, say, tryMove } = useMoves(latest, cells);
  const { dragging, drag } = useBoardDrag(latest, tryMove, say);
  const [focused, focus] = useFocus(cells, places, props.selected);
  const { actions, menu, closeMenu } = useCardActions(latest, { drag, focus, tryMove });
  const view: CardView<TItem> = {
    actions,
    cardId,
    cardLabel: props.cardLabel,
    moves: props.onMove !== undefined,
    renderCard: props.renderCard,
  };
  return { closeMenu, dragging, focused, menu, source, status, tryMove, view };
}

/** The board's menu, for the card it is open for. */
function Menu<TItem extends BoardItem>({
  board,
  menu,
}: {
  readonly board: BoardState<TItem>;
  readonly menu: BoardMenuState;
}): ReactElement {
  const { source } = board;
  const item = source.cells.flatMap((cell) => cell.items).find((entry) => entry.id === menu.id);
  return (
    <BoardMenu
      menu={menu}
      at={item === undefined ? undefined : placeOfItem(item, source.lanes !== undefined)}
      columns={source.columns}
      lanes={source.lanes}
      allowed={(to) => item !== undefined && source.judge(item, to).allowed}
      move={(to) => {
        if (item !== undefined) {
          board.tryMove(item, to, "menu");
        }
      }}
      finalFocus={(moved) => {
        const body = cardBody(source.cardId(menu.id));
        return !moved && menu.opener.isConnected ? menu.opener : (body ?? false);
      }}
      onClose={() => {
        board.closeMenu();
      }}
    />
  );
}

/** Cards in columns, and in lanes across them, that the user can move with the mouse or the keyboard.
 *
 * @use For work laid out by stage, such as tickets by state or orders by status, with a lane per person or desk when
 * the work is split that way. For rows to sort and compare, use DataTable or parallax's grid.
 * @see Badge, DropdownMenu, Sheet
 *
 * @example
 * ```tsx
 * import { Board } from "@basis/ui";
 *
 * // The columns' ids are the board's: an item in any other column does not compile, and onMove gets them.
 * const columns = [
 *   { id: "todo", title: "To do" },
 *   { id: "doing", title: "Doing" },
 *   { id: "done", title: "Done" },
 * ] as const;
 * const items = [
 *   { column: "todo", id: "1", title: "Settle the batch" },
 *   { column: "doing", id: "2", title: "Retry the feed" },
 * ] as const;
 *
 * <Board
 *   aria-label="Work"
 *   columns={columns}
 *   items={items}
 *   cardLabel={(item) => item.title}
 *   renderCard={(item) => item.title}
 *   canMove={(item, to) => to.column !== "done" || item.column === "doing" || "Finish it in Doing first."}
 *   onMove={() => undefined}
 * />;
 * ```
 */
function Board<
  TItem extends BoardItem<TColumn, ItemLane<TLane>>,
  const TColumn extends string = string,
  const TLane extends string = never,
>(props: BoardProps<TItem, TColumn, TLane>): ReactElement {
  const { columns, lanes } = props;
  const cells = cellsOf(columns, lanes, props.items);
  const places = placesOf(cells);
  const empties = emptiesOf(cells, props.empty);
  const board = useBoard(props, cells, places);
  const { view, focused, dragging, menu } = board;
  const menuFor = menu?.open === true ? menu.id : undefined;
  return (
    <section
      aria-label={props["aria-label"]}
      data-slot="board"
      // The board's columns are its own geometry, so the template is a CSS variable, as the lint allows a style.
      style={{ "--board-template": template(columns.length, lanes !== undefined) }}
      className={cn(
        "relative grid min-h-0 auto-rows-min grid-cols-(--board-template) gap-1 overflow-auto",
        props.className,
      )}
    >
      <Headings columns={columns} withLanes={lanes !== undefined} />
      {cells.map((cell, index) => (
        <BoardRowPart key={cell.name} lane={index % columns.length === 0 ? cell.lane : undefined}>
          <Cell
            cell={cell}
            view={view}
            empty={empties[index]}
            focused={inCell(focused, places, cell.name)}
            selected={inCell(props.selected, places, cell.name)}
            dragging={inCell(dragging?.id, places, cell.name)}
            menuFor={inCell(menuFor, places, cell.name)}
            over={sameKey(dragging?.over, { column: cell.column.id, lane: cell.lane?.id })}
          />
        </BoardRowPart>
      ))}
      {menu === undefined || !view.moves ? null : <Menu board={board} menu={menu} />}
      <output aria-live="polite" className="sr-only">
        {board.status}
      </output>
    </section>
  );
}

export { Board };
export type { BoardColumn, BoardLane, BoardProps } from "./board-props.ts";
export type { BoardItem, BoardMove } from "./board-model.ts";
