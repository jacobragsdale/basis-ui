/* Board's keyboard, on a board rendered with the test's own spies: one tab stop, the menu opened from the card with
 * Shift+F10 or the context-menu key, a card moved by Ctrl with an arrow or by the menu's keys, the focus left on the
 * moved card in its new cell, the status line that says each move or refusal, and a read-only board. */

import "#styles.css";

import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Harness } from "./board-harness.tsx";

/** Renders `element` and returns the board in it, named "Tickets". */
async function boardIn(element: ReactElement): Promise<Locator> {
  const screen = await render(element);
  const board = screen.getByRole("region", { name: "Tickets" });
  await expect.element(board).toBeVisible();
  return board;
}

/** A card's body in the board, or in one of its cells, by its text. */
function card(board: Locator, name: string, cell?: string): Locator {
  const within = cell === undefined ? board : board.getByRole("list", { exact: true, name: cell });
  return within.getByRole("button", { exact: true, name });
}

/** Puts the focus on a card's body, as Tab or a click would. */
function focus(board: Locator, name: string): void {
  card(board, name).element().focus();
}

/** The names of the board's buttons that Tab reaches. */
function tabStops(board: Locator): readonly string[] {
  return [...board.element().querySelectorAll<HTMLElement>("button")]
    .filter((button) => button.tabIndex >= 0)
    .map((button) => button.getAttribute("aria-label") ?? button.textContent);
}

/** Waits for the board's status line to say `text`. */
async function says(board: Locator, text: string): Promise<void> {
  await expect.element(board.getByRole("status")).toHaveTextContent(text);
}

/** A spy for `onMove`. */
function onMoveSpy(): () => void {
  return vi.fn<() => void>();
}

/** A `canMove` that refuses Done, with the reason given, or none. */
function refusingDone(
  reason?: string,
): (ticket: unknown, to: { readonly column: string }) => boolean | string {
  return vi.fn((_ticket: unknown, to: { readonly column: string }) =>
    to.column === "done" ? (reason ?? false) : true,
  );
}

describe("Board's tab stop and menu keys", () => {
  test("is one tab stop: the focused card and its button, the only one of the board's 4 menu buttons Tab reaches", async () => {
    const board = await boardIn(
      <>
        <button type="button">Before</button>
        <Harness onMove={onMoveSpy()} />
        <button type="button">After</button>
      </>,
    );
    expect(board.getByRole("button", { name: /^Move .* to$/u }).all()).toHaveLength(4);
    expect(tabStops(board)).toStrictEqual(["Index the batch", "Move Index the batch to"]);
    page.getByRole("button", { name: "Before" }).element().focus();
    await userEvent.tab();
    await expect.element(card(board, "Index the batch")).toHaveFocus();
    await userEvent.tab();
    await expect
      .element(board.getByRole("button", { name: "Move Index the batch to" }))
      .toHaveFocus();
    await userEvent.tab();
    await expect.element(page.getByRole("button", { name: "After" })).toHaveFocus();
  });

  test("moves the tab stop, menu button and all, with the focus", async () => {
    const board = await boardIn(<Harness onMove={onMoveSpy()} />);
    focus(board, "Index the batch");
    await userEvent.keyboard("{ArrowRight}");
    await expect.element(card(board, "Rework the loader")).toHaveFocus();
    expect(tabStops(board)).toStrictEqual(["Rework the loader", "Move Rework the loader to"]);
  });

  test("opens the card's menu on Shift+F10, on its first item, and Escape gives the focus back", async () => {
    const board = await boardIn(<Harness onMove={onMoveSpy()} />);
    focus(board, "Index the batch");
    await userEvent.keyboard("{Shift>}{F10}{/Shift}");
    await expect.element(page.getByRole("menuitem", { name: "Doing" })).toHaveFocus();
    await expect
      .element(board.getByRole("button", { name: "Move Index the batch to" }))
      .toHaveAttribute("aria-expanded", "true");
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
    await expect.element(card(board, "Index the batch")).toHaveFocus();
  });

  test("opens the card's menu on the context-menu key", async () => {
    const board = await boardIn(<Harness onMove={onMoveSpy()} />);
    focus(board, "Rework the loader");
    await userEvent.keyboard("{ContextMenu}");
    await expect.element(page.getByRole("menuitem", { name: "To do" })).toHaveFocus();
  });

  test("moves a card by the menu's keys, leaves the focus on it in its new cell, and says so", async () => {
    const onMove = vi.fn<() => void>();
    const board = await boardIn(<Harness onMove={onMove} />);
    focus(board, "Index the batch");
    await userEvent.keyboard("{Shift>}{F10}{/Shift}");
    await expect.element(page.getByRole("menuitem", { name: "Doing" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await expect.element(card(board, "Index the batch", "Done")).toHaveFocus();
    await says(board, "Moved Index the batch to Done");
    expect(onMove).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "1" }), {
      column: "done",
      lane: undefined,
    });
  });
});

describe("Board's moving and opening keys", () => {
  test("moves a card to the next column on Ctrl with Left or Right, keeping the focus on it", async () => {
    const onMove = vi.fn<() => void>();
    const board = await boardIn(<Harness onMove={onMove} />);
    focus(board, "Retry the feed");
    await userEvent.keyboard("{Control>}{ArrowRight}{/Control}");
    await expect.element(card(board, "Retry the feed", "Doing")).toHaveFocus();
    await says(board, "Moved Retry the feed to Doing");
    await userEvent.keyboard("{Control>}{ArrowLeft}{/Control}");
    await expect.element(card(board, "Retry the feed", "To do")).toHaveFocus();
    await says(board, "Moved Retry the feed to To do");
    expect(onMove).toHaveBeenCalledTimes(2);
  });

  test("moves a card to the next lane on Ctrl with Up or Down, and says the lane", async () => {
    const board = await boardIn(<Harness withLanes onMove={onMoveSpy()} />);
    focus(board, "Index the batch");
    await userEvent.keyboard("{Control>}{ArrowDown}{/Control}");
    await expect.element(card(board, "Index the batch", "Blake, To do")).toHaveFocus();
    await says(board, "Moved Index the batch to To do in Blake");
  });

  test("says why canMove refused a key's move, and leaves the card where it was, with the focus", async () => {
    const onMove = vi.fn<() => void>();
    const canMove = refusingDone("Only a reviewer closes a ticket.");
    const board = await boardIn(<Harness onMove={onMove} canMove={canMove} />);
    focus(board, "Rework the loader");
    await userEvent.keyboard("{Control>}{ArrowRight}{/Control}");
    await says(board, "Rework the loader was not moved to Done: Only a reviewer closes a ticket.");
    await expect.element(card(board, "Rework the loader", "Doing")).toHaveFocus();
    expect(onMove).not.toHaveBeenCalled();
    expect(canMove).toHaveBeenCalledWith(expect.objectContaining({ id: "3" }), {
      column: "done",
      lane: undefined,
    });
  });

  test("says a refused move was not made when canMove gives no reason", async () => {
    const board = await boardIn(<Harness onMove={onMoveSpy()} canMove={refusingDone()} />);
    focus(board, "Rework the loader");
    await userEvent.keyboard("{Control>}{ArrowRight}{/Control}");
    await says(board, "Rework the loader was not moved to Done");
    expect(board.getByRole("status").element().textContent).toBe(
      "Rework the loader was not moved to Done",
    );
  });

  test("opens a card on Enter and chooses it on Space", async () => {
    const onOpen = vi.fn<() => void>();
    const onSelect = vi.fn<() => void>();
    const board = await boardIn(<Harness onOpen={onOpen} onSelect={onSelect} />);
    focus(board, "Retry the feed");
    await userEvent.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "2" }));
    await userEvent.keyboard(" ");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "2" }));
  });

  test("on a board without onMove, moves the focus but no card: no menu button, no drag, no move on Ctrl or Shift+F10", async () => {
    const board = await boardIn(<Harness />);
    expect(board.getByRole("button", { name: /^Move/u }).all()).toHaveLength(0);
    await expect
      .element(board.getByRole("listitem").filter({ hasText: "Index the batch" }))
      .toHaveAttribute("draggable", "false");
    focus(board, "Index the batch");
    await userEvent.keyboard("{Shift>}{F10}{/Shift}{Control>}{ArrowRight}{/Control}");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
    await expect.element(card(board, "Rework the loader", "Doing")).toHaveFocus();
    await expect.element(card(board, "Index the batch", "To do")).toBeVisible();
    await expect.element(board.getByRole("status")).toBeEmptyDOMElement();
  });
});
