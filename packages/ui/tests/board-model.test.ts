/* Board's model: the cells its items fall into, where each key takes the focus among their cards, and where Ctrl with
 * an arrow moves a card. The board itself, its focus, menu and drag, is tested in the gallery, in a browser. */

import { describe, expect, test } from "vite-plus/test";

import { cellsOf, moveFocus, stepMove, verdict, whereText } from "#components/board-model.ts";
import type { BoardItem } from "#components/board-model.ts";

const columns = [
  { id: "todo", title: "To do" },
  { id: "doing", title: "Doing" },
  { id: "review", title: "In review" },
  { id: "done", title: "Done" },
];
const lanes = [
  { id: "avery", title: "Avery" },
  { id: "blake", title: "Blake" },
  { id: "casey", title: "Casey" },
];

function item(id: string, column: string, lane?: string): BoardItem {
  return { column, id, lane };
}

/* A board without lanes: a, b and c in To do, nothing in Doing, d in In review, e and f in Done. */
const row = cellsOf(columns, undefined, [
  item("a", "todo"),
  item("b", "todo"),
  item("c", "todo"),
  item("d", "review"),
  item("e", "done"),
  item("f", "done"),
]);

/* A board with lanes: Avery has a and b in To do and c in Done; Blake nothing; Casey d in To do and e, f in Doing. */
const grid = cellsOf(columns, lanes, [
  item("a", "todo", "avery"),
  item("b", "todo", "avery"),
  item("c", "done", "avery"),
  item("d", "todo", "casey"),
  item("e", "doing", "casey"),
  item("f", "doing", "casey"),
]);

describe("cellsOf", () => {
  test("makes a cell for each column in each lane, in order, each with its items in the order given", () => {
    expect(grid.map((cell) => `${cell.lane?.id ?? ""} ${cell.column.id}`)).toStrictEqual([
      "avery todo",
      "avery doing",
      "avery review",
      "avery done",
      "blake todo",
      "blake doing",
      "blake review",
      "blake done",
      "casey todo",
      "casey doing",
      "casey review",
      "casey done",
    ]);
    expect(grid[0]?.items.map((entry) => entry.id)).toStrictEqual(["a", "b"]);
    expect(grid[9]?.items.map((entry) => entry.id)).toStrictEqual(["e", "f"]);
  });

  test("puts an item whose column or lane is not on the board in no cell", () => {
    const cells = cellsOf(columns, lanes, [
      item("a", "todo", "avery"),
      item("lost", "archived", "avery"),
      item("stray", "todo", "drew"),
    ]);
    expect(cells.flatMap((cell) => cell.items.map((entry) => entry.id))).toStrictEqual(["a"]);
  });

  test("ignores an item's lane on a board without lanes", () => {
    const cells = cellsOf(columns, undefined, [item("a", "todo", "avery")]);
    expect(cells).toHaveLength(columns.length);
    expect(cells[0]?.items.map((entry) => entry.id)).toStrictEqual(["a"]);
  });
});

describe("moveFocus", () => {
  test("moves down and up within a cell", () => {
    expect(moveFocus(row, "a", "ArrowDown")).toBe("b");
    expect(moveFocus(row, "c", "ArrowUp")).toBe("b");
  });

  test("goes to a cell's first card on Home and its last on End", () => {
    expect(moveFocus(row, "b", "Home")).toBe("a");
    expect(moveFocus(row, "b", "End")).toBe("c");
    expect(moveFocus(grid, "f", "Home")).toBe("e");
  });

  test("moves right and left to the same place in the next cell that holds a card, skipping empty ones", () => {
    expect(moveFocus(row, "a", "ArrowRight")).toBe("d");
    expect(moveFocus(row, "d", "ArrowLeft")).toBe("a");
    expect(moveFocus(row, "d", "ArrowRight")).toBe("e");
  });

  test("takes a shorter cell's last card when it has no card at the same place", () => {
    expect(moveFocus(row, "c", "ArrowRight")).toBe("d");
    expect(moveFocus(row, "b", "ArrowRight")).toBe("d");
  });

  test("stays within a lane's row, going nowhere past its ends", () => {
    expect(moveFocus(grid, "c", "ArrowRight")).toBeUndefined();
    expect(moveFocus(grid, "a", "ArrowLeft")).toBeUndefined();
    expect(moveFocus(grid, "d", "ArrowLeft")).toBeUndefined();
  });

  test("moves down from a cell's last card to the first card of the nearest lane below that holds one", () => {
    expect(moveFocus(grid, "b", "ArrowDown")).toBe("d");
    expect(moveFocus(grid, "d", "ArrowUp")).toBe("b");
  });

  test("goes nowhere up from the first lane or down from the last", () => {
    expect(moveFocus(grid, "a", "ArrowUp")).toBeUndefined();
    expect(moveFocus(grid, "f", "ArrowDown")).toBeUndefined();
    expect(moveFocus(row, "c", "ArrowDown")).toBeUndefined();
  });

  test("moves nowhere from a card in no cell, or on another key", () => {
    expect(moveFocus(row, "lost", "ArrowDown")).toBeUndefined();
    expect(moveFocus(row, undefined, "Home")).toBeUndefined();
    expect(moveFocus(row, "a", "Enter")).toBeUndefined();
    expect(moveFocus(row, "a", "toString")).toBeUndefined();
  });
});

describe("stepMove", () => {
  const board = { columns, lanes };

  test("moves a card to the next column on Left and Right, keeping its lane", () => {
    const at = { column: "doing", lane: "blake" };
    expect(stepMove(board, at, "ArrowRight")).toStrictEqual({ column: "review", lane: "blake" });
    expect(stepMove(board, at, "ArrowLeft")).toStrictEqual({ column: "todo", lane: "blake" });
  });

  test("moves a card to the next lane on Up and Down, keeping its column", () => {
    const at = { column: "doing", lane: "blake" };
    expect(stepMove(board, at, "ArrowDown")).toStrictEqual({ column: "doing", lane: "casey" });
    expect(stepMove(board, at, "ArrowUp")).toStrictEqual({ column: "doing", lane: "avery" });
  });

  test("goes nowhere past the board's edges, by Up and Down without lanes, or on another key", () => {
    expect(stepMove(board, { column: "done", lane: "avery" }, "ArrowRight")).toBeUndefined();
    expect(stepMove(board, { column: "todo", lane: "avery" }, "ArrowUp")).toBeUndefined();
    expect(
      stepMove({ columns, lanes: undefined }, { column: "todo", lane: undefined }, "ArrowDown"),
    ).toBeUndefined();
    expect(stepMove(board, { column: "todo", lane: "avery" }, "Home")).toBeUndefined();
  });
});

describe("what canMove said, and where a move goes, in words", () => {
  test("takes true as allowed, and false or a sentence as refused, the sentence as the reason", () => {
    expect(verdict(true)).toStrictEqual({ allowed: true, reason: undefined });
    expect(verdict(false)).toStrictEqual({ allowed: false, reason: undefined });
    expect(verdict("Only a reviewer closes a ticket.")).toStrictEqual({
      allowed: false,
      reason: "Only a reviewer closes a ticket.",
    });
    expect(verdict("")).toStrictEqual({ allowed: false, reason: undefined });
  });

  test("names a cell by its column, then its lane", () => {
    expect(whereText({ columns, lanes }, { column: "doing", lane: "blake" })).toBe(
      "Doing in Blake",
    );
    expect(whereText({ columns, lanes: undefined }, { column: "done", lane: undefined })).toBe(
      "Done",
    );
  });
});
