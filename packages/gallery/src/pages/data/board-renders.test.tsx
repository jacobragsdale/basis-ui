/* How many cards Board draws again: a key, a drag or a click renders again only the one or two cards whose focus,
 * choice or drag changed, and `renderCard` itself runs only for an item that changed, so a board of hundreds of cards
 * costs the cards it touches. Before step 9.4 the board's callbacks were made anew on every render, and every card
 * drew again: `renderCard` ran for 60 of these 60 cards on each key. */

import "#styles.css";

import { Board } from "@basis/ui";
import type { BoardColumn, BoardItem, BoardLane } from "@basis/ui";
import { useState } from "react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { dragEvent } from "./board-test-data.ts";

type Column = "a" | "b" | "c";
type Lane = "x" | "y";

interface Card extends BoardItem<Column, Lane> {
  readonly title: string;
}

const columns: readonly BoardColumn<Column>[] = [
  { id: "a", title: "A" },
  { id: "b", title: "B" },
  { id: "c", title: "C" },
];
const lanes: readonly BoardLane<Lane>[] = [
  { id: "x", title: "X" },
  { id: "y", title: "Y" },
];
const columnIds: readonly Column[] = ["a", "b", "c"];

/** 60 cards, a column each in turn, 30 to a lane: card 0 is in X's A, with card 3 under it, and card 1 in X's B. */
const cards: readonly Card[] = Array.from({ length: 60 }, (_unused, index) => ({
  column: columnIds[index % columnIds.length] ?? "a",
  id: `c${String(index)}`,
  lane: index < 30 ? "x" : "y",
  title: `Card ${String(index)}`,
}));

/** The ids of the cards drawn, in the order drawn. */
const drawn: string[] = [];

function renderCard(card: Card): string {
  drawn.push(card.id);
  return card.title;
}

function cardLabel(card: Card): string {
  return card.title;
}

function moveNothing(): void {
  // The tests drag over cells, and drop nowhere.
}

/** The cards, on a board that moves them and holds the chosen one, as an app does. */
function Counted(): ReactElement {
  const [selected, setSelected] = useState<string | undefined>();
  return (
    <Board
      aria-label="Cards"
      columns={columns}
      lanes={lanes}
      items={cards}
      cardLabel={cardLabel}
      renderCard={renderCard}
      selected={selected}
      onSelect={(card) => {
        setSelected(card.id);
      }}
      onMove={moveNothing}
    />
  );
}

/** Waits for the next frame, by which React has drawn what an event asked for. */
async function nextFrame(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<number>();
  requestAnimationFrame(resolve);
  await promise;
}

/** Starts a drag of `card` and holds it over the cell `over`, until the board marks the cell. */
async function pickUp(
  card: Locator,
  drag: { readonly data: DataTransfer; readonly over: Locator },
): Promise<void> {
  dragEvent(card.element(), "dragstart", { data: drag.data });
  dragEvent(drag.over.element(), "dragover", { data: drag.data });
  await expect.element(drag.over).toHaveAttribute("data-drop-target", "");
  await nextFrame();
}

/** Drags the card in hand from the cell `left` into `entered`, and waits for the board to mark it. */
async function crossInto(
  entered: Locator,
  drag: { readonly data: DataTransfer; readonly left: Locator },
): Promise<void> {
  const { data, left } = drag;
  dragEvent(left.element(), "dragleave", { data, related: entered.element() });
  dragEvent(entered.element(), "dragover", { data });
  await expect.element(entered).toHaveAttribute("data-drop-target", "");
  await expect.element(left).not.toHaveAttribute("data-drop-target");
  await nextFrame();
}

beforeEach(() => {
  drawn.length = 0;
});

describe("Board's renders", () => {
  test("draws every card once at first", async () => {
    const screen = await render(<Counted />);
    await expect
      .element(screen.getByRole("button", { exact: true, name: "Card 59" }))
      .toBeVisible();
    expect(drawn).toHaveLength(cards.length);
  });

  test("draws, on an arrow key, no card but the two that lose and gain the focus", async () => {
    const screen = await render(<Counted />);
    screen.getByRole("button", { exact: true, name: "Card 0" }).element().focus();
    await nextFrame();
    drawn.length = 0;
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(screen.getByRole("button", { exact: true, name: "Card 3" })).toHaveFocus();
    await nextFrame();
    expect(drawn.filter((id) => id !== "c0" && id !== "c3")).toStrictEqual([]);
  });

  test("draws, on a drag over a cell boundary, no card", async () => {
    const screen = await render(<Counted />);
    const data = new DataTransfer();
    const left = screen.getByRole("list", { exact: true, name: "X, B" });
    const entered = screen.getByRole("list", { exact: true, name: "X, C" });
    await pickUp(screen.getByRole("listitem").filter({ hasText: /^Card 0$/u }), {
      data,
      over: left,
    });
    drawn.length = 0;
    await crossInto(entered, { data, left });
    expect(drawn).toStrictEqual([]);
  });

  test("draws, on a click that chooses a card, no card but the two whose focus and choice change", async () => {
    const screen = await render(<Counted />);
    await expect.element(screen.getByRole("button", { exact: true, name: "Card 0" })).toBeVisible();
    drawn.length = 0;
    const chosen = screen.getByRole("button", { exact: true, name: "Card 31" });
    await chosen.click();
    await expect.element(chosen).toHaveAttribute("aria-pressed", "true");
    await nextFrame();
    expect(drawn.filter((id) => id !== "c0" && id !== "c31")).toStrictEqual([]);
  });
});
