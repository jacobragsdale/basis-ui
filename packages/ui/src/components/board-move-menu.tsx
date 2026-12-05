/* The board's "Move to" menu: one for the whole board, made when it opens, beside the card that opened it, as
 * DataTable's row menu is (data-table-row-menu.tsx), rather than a Base UI menu and trigger on every card, which a
 * board of hundreds of cards paid for on its first draw. It lists every column but the card's own, and on a board with
 * lanes every other lane, that `canMove` allows. Each card has a plain button that opens it, in the tab order only on
 * the card that holds the board's focus; the context-menu key or Shift+F10 opens it from the card itself. The menu
 * takes the focus on its first item when the keyboard opened it, and gives it back to what opened it when it closes,
 * or, after a move, to the card in its new cell. */

import { cn } from "cn";
import { useRef } from "react";
import type { ReactElement } from "react";

import { EllipsisIcon } from "#vendor/lucide/ellipsis.tsx";

import type { BoardMove } from "./board-model.ts";
import { buttonVariants } from "./button-variants.ts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "./dropdown-menu.tsx";

/** The card whose menu is open, or was last: its id, the card it sits beside, what opened it, and whether the
 * keyboard did. It is kept once closed, so the menu can close as it opened. */
interface BoardMenuState {
  readonly id: string;
  readonly anchor: HTMLElement;
  readonly opener: HTMLElement;
  readonly keyboard: boolean;
  readonly open: boolean;
}

interface Target {
  readonly id: string;
  readonly title: string;
}

/** The first item a menu's keyboard user lands on. */
const firstItem = '[role^="menuitem"]:not([aria-disabled="true"])';

const triggerClasses = cn(buttonVariants({ size: "icon-xs", variant: "ghost" }));

/** A card's button that opens the board's menu for it, in the tab order only while its card holds the focus. */
function MoveTrigger({
  label,
  focused,
  open,
  onOpen,
}: {
  readonly label: string;
  readonly focused: boolean;
  readonly open: boolean;
  readonly onOpen: (opener: HTMLElement, keyboard: boolean) => void;
}): ReactElement {
  return (
    <button
      type="button"
      data-slot="button"
      aria-label={`Move ${label} to`}
      aria-haspopup="menu"
      aria-expanded={open}
      tabIndex={focused ? 0 : -1}
      className={triggerClasses}
      onClick={(event) => {
        // A click the keyboard makes, by Enter or Space, has no pointer's count of clicks.
        onOpen(event.currentTarget, event.detail === 0);
      }}
    >
      <EllipsisIcon />
    </button>
  );
}

function Targets({
  title,
  targets,
  pick,
}: {
  readonly title: string;
  readonly targets: readonly Target[];
  readonly pick: (id: string) => void;
}): ReactElement {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>{title}</DropdownMenuLabel>
      {targets.map((target) => (
        <DropdownMenuItem
          key={target.id}
          onClick={() => {
            pick(target.id);
          }}
        >
          {target.title}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}

/** The cells a card may move to: every other column and every other lane that `allowed` takes. */
function targetsFor(
  board: {
    readonly columns: readonly Target[];
    readonly lanes: readonly Target[] | undefined;
    readonly allowed: (to: BoardMove) => boolean;
  },
  at: BoardMove,
): { readonly columns: readonly Target[]; readonly lanes: readonly Target[] } {
  return {
    columns: board.columns.filter(
      (column) => column.id !== at.column && board.allowed({ ...at, column: column.id }),
    ),
    lanes: (board.lanes ?? []).filter(
      (lane) => lane.id !== at.lane && board.allowed({ ...at, lane: lane.id }),
    ),
  };
}

/** Where a card may move: every other column, then every other lane, that `canMove` allows. */
function MenuTargets({
  at,
  columns,
  lanes,
  allowed,
  pick,
}: {
  readonly at: BoardMove;
  readonly columns: readonly Target[];
  readonly lanes: readonly Target[] | undefined;
  readonly allowed: (to: BoardMove) => boolean;
  readonly pick: (to: BoardMove) => void;
}): ReactElement {
  const targets = targetsFor({ allowed, columns, lanes }, at);
  return (
    <>
      <Targets
        title="Move to"
        targets={targets.columns}
        pick={(column) => {
          pick({ ...at, column });
        }}
      />
      {targets.lanes.length > 0 ? <DropdownMenuSeparator /> : null}
      {targets.lanes.length > 0 ? (
        <Targets
          title="Move to lane"
          targets={targets.lanes}
          pick={(lane) => {
            pick({ ...at, lane });
          }}
        />
      ) : null}
    </>
  );
}

interface BoardMenuProps {
  readonly menu: BoardMenuState;
  /** Where the card the menu is for is, or `undefined` once it has left the board. */
  readonly at: BoardMove | undefined;
  readonly columns: readonly Target[];
  readonly lanes: readonly Target[] | undefined;
  /** Whether `canMove` lets the card go to a cell. */
  readonly allowed: (to: BoardMove) => boolean;
  readonly move: (to: BoardMove) => void;
  /** Where the focus goes when the menu closes: the moved card after a move, else what opened the menu. */
  readonly finalFocus: (moved: boolean) => HTMLElement | false;
  readonly onClose: () => void;
}

/** The board's one "Move to" menu, beside the card it is open for. */
function BoardMenu({
  menu,
  at,
  move,
  finalFocus,
  onClose,
  ...targets
}: BoardMenuProps): ReactElement {
  const popup = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  return (
    <DropdownMenu
      open={menu.open}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      onOpenChangeComplete={(open) => {
        if (open) {
          moved.current = false;
        }
        if (open && menu.keyboard) {
          popup.current?.querySelector<HTMLElement>(firstItem)?.focus();
        }
      }}
    >
      <DropdownMenuContent
        ref={popup}
        anchor={menu.anchor}
        finalFocus={() => finalFocus(moved.current)}
        align="end"
        className="w-auto"
      >
        {at === undefined ? null : (
          <MenuTargets
            at={at}
            {...targets}
            pick={(to) => {
              moved.current = true;
              move(to);
            }}
          />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export { BoardMenu, MoveTrigger };
export type { BoardMenuState };
