/* One cell of a board, a column in a lane, with its cards: each a draggable card holding the card's body, which takes
 * the focus and is clicked to choose it, and the button that opens the board's "Move to" menu beside it, so no control
 * sits inside another. A run of cards that share a section is headed by it, such as the on-hold strip at the foot of a
 * person's Doing.
 *
 * A cell and a card are each drawn again only when what they show changes: the board hands every one the same
 * callbacks, and each its own focus, selection and drag, so an arrow key draws the two cards the focus leaves and
 * reaches. React's `memo` takes a component without its type parameter, so each is the memoised component behind a
 * function that gives the type back. */

import { cn } from "cn";
import { Fragment, memo } from "react";
import type { HTMLAttributes, KeyboardEvent, ReactElement, ReactNode } from "react";

import type { BoardDragHandlers } from "./board-drag.ts";
import type { BoardCell, BoardItem, BoardMove } from "./board-model.ts";
import { MoveTrigger } from "./board-move-menu.tsx";
import { boardCardVariants } from "./board-variants.ts";

/** What every card does, made once for the board. */
interface CardActions<TItem extends BoardItem> {
  /** Makes the card the board's focus, the one Tab reaches; its body calls it when it takes the focus. */
  readonly focus: (id: string) => void;
  readonly choose: (item: TItem) => void;
  readonly open: (item: TItem) => void;
  /** The board's keys, which each card's body answers: see Board. */
  readonly key: (event: KeyboardEvent<HTMLElement>, item: TItem) => void;
  readonly openMenu: (item: TItem, opener: HTMLElement, keyboard: boolean) => void;
  readonly drag: BoardDragHandlers<TItem>;
}

/** What every card of the board shares: how it draws, what it is called, and what it does. It changes only when the
 * app's `renderCard` or `cardLabel` does, or the board turns read only. */
interface CardView<TItem extends BoardItem> {
  readonly renderCard: (item: TItem) => ReactNode;
  readonly cardLabel: (item: TItem) => string;
  readonly cardId: (id: string) => string;
  readonly actions: CardActions<TItem>;
  /** Whether cards move, by a drag or the menu; `false` on a read-only board. */
  readonly moves: boolean;
}

function Section({ name }: { readonly name: string }): ReactElement {
  return (
    <li
      data-slot="board-section"
      className="flex items-center gap-2 px-1 pt-1 text-2xs font-medium text-muted-foreground uppercase"
    >
      <span className="h-px flex-1 bg-border" />
      {name}
      <span className="h-px flex-1 bg-border" />
    </li>
  );
}

interface CardProps<TItem extends BoardItem> {
  readonly item: TItem;
  readonly view: CardView<TItem>;
  /** Whether the card holds the board's focus, the one Tab reaches. */
  readonly focused: boolean;
  readonly selected: boolean;
  readonly dragging: boolean;
  /** Whether the board's menu is open for this card. */
  readonly menuOpen: boolean;
}

/** The card's body: what the app renders, as the button that takes the focus and chooses the card. Its text is its
 * accessible name, so what a sighted user reads is what a screen reader announces. */
function Body<TItem extends BoardItem>({
  item,
  view,
  focused,
  selected,
}: CardProps<TItem>): ReactElement {
  const { actions } = view;
  return (
    <button
      type="button"
      id={view.cardId(item.id)}
      aria-pressed={selected}
      tabIndex={focused ? 0 : -1}
      data-slot="board-card-body"
      className="min-w-0 flex-1 cursor-default rounded-sm text-left focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
      onFocus={() => {
        actions.focus(item.id);
      }}
      onClick={() => {
        actions.choose(item);
      }}
      onDoubleClick={() => {
        actions.open(item);
      }}
      onKeyDown={(event) => {
        actions.key(event, item);
      }}
    >
      {view.renderCard(item)}
    </button>
  );
}

/** A card's part in a drag, on a board whose cards move: the card carries itself. */
function cardDrag(
  view: CardView<BoardItem>,
  item: BoardItem,
): Pick<HTMLAttributes<HTMLElement>, "draggable" | "onDragEnd" | "onDragStart"> {
  const { drag } = view.actions;
  return view.moves
    ? {
        draggable: true,
        onDragEnd: () => {
          drag.end();
        },
        onDragStart: (event) => {
          drag.start(event, item);
        },
      }
    : { draggable: false };
}

/** A cell's part in a drag, on a board whose cards move: it takes the card, if `canMove` lets it. */
function cellDrop(
  view: CardView<BoardItem>,
  key: BoardMove,
): Pick<HTMLAttributes<HTMLElement>, "onDragLeave" | "onDragOver" | "onDrop"> {
  const { drag } = view.actions;
  return view.moves
    ? {
        onDragLeave: (event) => {
          drag.leave(event);
        },
        onDragOver: (event) => {
          drag.over(event, key);
        },
        onDrop: (event) => {
          drag.drop(event, key);
        },
      }
    : {};
}

function CardFrame(props: CardProps<BoardItem>): ReactElement {
  const { item, view, focused, selected, dragging, menuOpen } = props;
  const { actions } = view;
  return (
    <li
      data-slot="board-card"
      data-selected={selected ? "" : undefined}
      data-dragging={dragging ? "" : undefined}
      className={boardCardVariants({ selected })}
      {...cardDrag(view, item)}
    >
      <Body {...props} />
      {view.moves ? (
        <MoveTrigger
          label={view.cardLabel(item)}
          focused={focused}
          open={menuOpen}
          onOpen={(opener, keyboard) => {
            actions.openMenu(item, opener, keyboard);
          }}
        />
      ) : null}
    </li>
  );
}

const RememberedCard = memo(CardFrame);

/** A card, drawn again only when its item, its view or its own state changes. */
function Card<TItem extends BoardItem>(props: CardProps<TItem>): ReactElement;
function Card(props: CardProps<BoardItem>): ReactElement {
  return <RememberedCard {...props} />;
}

interface CellProps<TItem extends BoardItem> {
  readonly cell: BoardCell<TItem>;
  readonly view: CardView<TItem>;
  /** What the cell says while it is empty. */
  readonly empty: ReactNode;
  /** The id of the card in this cell that holds the board's focus, if one does: likewise the chosen card, the card
   * being dragged and the card whose menu is open, so a cell's props change only when one of its own cards' do. */
  readonly focused: string | undefined;
  readonly selected: string | undefined;
  readonly dragging: string | undefined;
  readonly menuFor: string | undefined;
  /** Whether a dragged card is over this cell, and the cell would take it. */
  readonly over: boolean;
}

function CellFrame({
  cell,
  view,
  empty,
  focused,
  selected,
  dragging,
  menuFor,
  over,
}: CellProps<BoardItem>): ReactElement {
  const key = { column: cell.column.id, lane: cell.lane?.id };
  return (
    <ul
      aria-label={
        cell.lane === undefined ? cell.column.title : `${cell.lane.title}, ${cell.column.title}`
      }
      data-slot="board-cell"
      data-drop-target={over ? "" : undefined}
      className={cn(
        "flex min-h-16 min-w-0 flex-col gap-1 rounded-md border border-transparent bg-muted p-1",
        over && "border-ring bg-accent",
      )}
      {...cellDrop(view, key)}
    >
      {cell.items.length === 0 ? (
        <li className="px-1 py-2 text-xs text-muted-foreground">{empty}</li>
      ) : null}
      {cell.items.map((item, index) => (
        <Fragment key={item.id}>
          {item.section !== undefined && item.section !== cell.items[index - 1]?.section ? (
            <Section name={item.section} />
          ) : null}
          <Card
            item={item}
            view={view}
            focused={item.id === focused}
            selected={item.id === selected}
            dragging={item.id === dragging}
            menuOpen={item.id === menuFor}
          />
        </Fragment>
      ))}
    </ul>
  );
}

const RememberedCell = memo(CellFrame);

/** A cell, drawn again only when its cards, the view or its own cards' state changes. */
function Cell<TItem extends BoardItem>(props: CellProps<TItem>): ReactElement;
function Cell(props: CellProps<BoardItem>): ReactElement {
  return <RememberedCell {...props} />;
}

export { Cell, type CardActions, type CardView };
