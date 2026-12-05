import "#styles.css";

import { describe, expect, test, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Harness } from "./board-harness.tsx";

describe("Board's pointer", () => {
  test("moves a card by its menu, leaves the focus on it in its new cell, and says so", async () => {
    const onMove = vi.fn<() => void>();
    const screen = await render(<Harness onMove={onMove} />);
    const board = screen.getByRole("region", { name: "Tickets" });
    await board.getByRole("button", { name: "Move Index the batch to" }).click();
    await page.getByRole("menuitem", { name: "Done" }).click();
    await expect
      .element(
        board
          .getByRole("list", { name: "Done" })
          .getByRole("button", { exact: true, name: "Index the batch" }),
      )
      .toHaveFocus();
    await expect
      .element(board.getByRole("status"))
      .toHaveTextContent("Moved Index the batch to Done");
    expect(onMove).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "1" }), {
      column: "done",
      lane: undefined,
    });
  });

  test("is one menu for the board, opened beside the card that asked for it", async () => {
    const screen = await render(<Harness withLanes onMove={vi.fn<() => void>()} />);
    const board = screen.getByRole("region", { name: "Tickets" });
    await board.getByRole("button", { name: "Move Rework the loader to" }).click();
    await expect.element(page.getByRole("menu")).toBeVisible();
    expect(page.getByRole("menu").all()).toHaveLength(1);
    expect(
      page
        .getByRole("menuitem")
        .all()
        .map((item) => item.element().textContent),
    ).toStrictEqual(["To do", "Done", "Avery"]);
    const menu = page.getByRole("menu").element().getBoundingClientRect();
    const loader = board
      .getByRole("listitem")
      .filter({ hasText: "Rework the loader" })
      .element()
      .getBoundingClientRect();
    expect(Math.abs(menu.top - loader.bottom)).toBeLessThan(16);
  });

  test("leaves out of the menu the cells canMove refuses", async () => {
    const canMove = vi.fn(
      (_ticket: unknown, to: { readonly column: string }) => to.column !== "done",
    );
    const screen = await render(<Harness onMove={vi.fn<() => void>()} canMove={canMove} />);
    const board = screen.getByRole("region", { name: "Tickets" });
    await board.getByRole("button", { name: "Move Index the batch to" }).click();
    await expect.element(page.getByRole("menuitem", { name: "Doing" })).toBeVisible();
    await expect.element(page.getByRole("menuitem", { name: "Done" })).not.toBeInTheDocument();
    expect(canMove).toHaveBeenCalledWith(expect.objectContaining({ id: "1" }), {
      column: "done",
      lane: undefined,
    });
  });

  test("moves a card dropped on another cell, and says so", async () => {
    const onMove = vi.fn<() => void>();
    const screen = await render(<Harness onMove={onMove} />);
    const board = screen.getByRole("region", { name: "Tickets" });
    await board
      .getByRole("listitem")
      .filter({ hasText: "Index the batch" })
      .dropTo(board.getByRole("list", { name: "Doing" }));
    await expect
      .element(
        board.getByRole("list", { name: "Doing" }).getByRole("button", { name: "Index the batch" }),
      )
      .toBeVisible();
    await expect
      .element(board.getByRole("status"))
      .toHaveTextContent("Moved Index the batch to Doing");
    expect(onMove).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "1" }), {
      column: "doing",
      lane: undefined,
    });
  });

  test("refuses a drop canMove refuses, and says why", async () => {
    const onMove = vi.fn<() => void>();
    const canMove = vi.fn((_ticket: unknown, to: { readonly column: string }) =>
      to.column === "done" ? "Only a reviewer closes a ticket." : true,
    );
    const screen = await render(<Harness onMove={onMove} canMove={canMove} />);
    const board = screen.getByRole("region", { name: "Tickets" });
    await board
      .getByRole("listitem")
      .filter({ hasText: "Rework the loader" })
      .dropTo(board.getByRole("list", { name: "Done" }));
    await expect
      .element(board.getByRole("status"))
      .toHaveTextContent(
        "Rework the loader was not moved to Done: Only a reviewer closes a ticket.",
      );
    expect(onMove).not.toHaveBeenCalled();
    await expect
      .element(
        board
          .getByRole("list", { name: "Doing" })
          .getByRole("button", { name: "Rework the loader" }),
      )
      .toBeVisible();
  });

  test("opens a card on a double click", async () => {
    const onOpen = vi.fn<() => void>();
    const screen = await render(<Harness onOpen={onOpen} />);
    await userEvent.dblClick(
      screen
        .getByRole("region", { name: "Tickets" })
        .getByRole("button", { name: "Fix the imports" }),
    );
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "4" }));
  });

  test("drags nothing on a board without onMove", async () => {
    const screen = await render(<Harness />);
    const board = screen.getByRole("region", { name: "Tickets" });
    await board
      .getByRole("listitem")
      .filter({ hasText: "Index the batch" })
      .dropTo(board.getByRole("list", { name: "Doing" }));
    await expect
      .element(
        board.getByRole("list", { name: "To do" }).getByRole("button", { name: "Index the batch" }),
      )
      .toBeVisible();
    await expect.element(board.getByRole("status")).toHaveTextContent("");
  });
});
