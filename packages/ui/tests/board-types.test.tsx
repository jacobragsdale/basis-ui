/* Board's types: its column and lane ids are inferred from `columns` and `lanes`, an item in a column the board does
 * not have fails to compile, and `onMove`, `canMove` and `empty` hand the app its own ids. Columns typed `string`, as
 * a board whose columns come from data has, take any item. Each test builds the element, which runs nothing, so what
 * it proves is that the file compiles: `vp check` type-checks it, and each `@ts-expect-error` fails the check if its
 * line compiles. */

import { describe, expect, expectTypeOf, test } from "vite-plus/test";

import { Board } from "@basis/ui";
import type { BoardColumn, BoardItem, BoardLane, BoardMove } from "@basis/ui";

type State = "todo" | "doing" | "done";
type Person = "avery" | "blake";

interface Ticket extends BoardItem<State, Person> {
  readonly title: string;
}

const states: readonly BoardColumn<State>[] = [
  { id: "todo", title: "To do" },
  { id: "doing", title: "Doing" },
  { id: "done", title: "Done" },
];
const people: readonly BoardLane<Person>[] = [
  { id: "avery", title: "Avery" },
  { id: "blake", title: "Blake" },
];
const tickets: readonly Ticket[] = [{ column: "todo", id: "1", lane: "avery", title: "Settle" }];

function title(item: { readonly title: string }): string {
  return item.title;
}

describe("Board's ids", () => {
  test("are inferred from columns written in place, and onMove and canMove take them", () => {
    const element = (
      <Board
        aria-label="Work"
        columns={[
          { id: "todo", title: "To do" },
          { id: "done", title: "Done" },
        ]}
        items={[{ column: "todo", id: "1", title: "Settle" }]}
        cardLabel={title}
        renderCard={title}
        canMove={(_item, to) => {
          expectTypeOf(to).toEqualTypeOf<BoardMove<"todo" | "done", never>>();
          return true;
        }}
        onMove={(_item, to) => {
          expectTypeOf(to.column).toEqualTypeOf<"todo" | "done">();
        }}
      />
    );
    expect(element.type).toBe(Board);
  });

  test("refuse an item in a column the board does not have", () => {
    const element = (
      <Board
        aria-label="Work"
        columns={[
          { id: "todo", title: "To do" },
          { id: "done", title: "Done" },
        ]}
        items={[
          {
            // @ts-expect-error -- "dong" is not a column of the board.
            column: "dong",
            id: "1",
            title: "Settle",
          },
        ]}
        cardLabel={(item) => item.id}
        renderCard={(item) => item.id}
      />
    );
    expect(element.type).toBe(Board);
  });

  test("refuse items typed with any column when the board's columns are its own", () => {
    const loose: readonly {
      readonly id: string;
      readonly column: string;
      readonly title: string;
    }[] = [];
    const element = (
      <Board
        aria-label="Work"
        columns={states}
        // @ts-expect-error -- an item's column may be any string, and the board takes only its own.
        items={loose}
        cardLabel={(item) => item.id}
        renderCard={(item) => item.id}
      />
    );
    expect(element.type).toBe(Board);
  });

  test("give onMove, canMove and empty the board's column and lane ids, and its items", () => {
    const element = (
      <Board
        aria-label="Work"
        columns={states}
        lanes={people}
        items={tickets}
        cardLabel={title}
        renderCard={title}
        canMove={(item, to) => {
          expectTypeOf(item).toEqualTypeOf<Ticket>();
          expectTypeOf(to).toEqualTypeOf<BoardMove<State, Person>>();
          return to.column !== "done" || "Only a reviewer closes a ticket.";
        }}
        onMove={(_item, to) => {
          expectTypeOf(to.lane).toEqualTypeOf<Person | undefined>();
        }}
        empty={(column, lane) => {
          expectTypeOf(column.id).toEqualTypeOf<State>();
          expectTypeOf(lane?.id).toEqualTypeOf<Person | undefined>();
          return "Nothing here";
        }}
      />
    );
    expect(element.type).toBe(Board);
  });

  test("refuse a lane the board does not have", () => {
    const element = (
      <Board
        aria-label="Work"
        columns={states}
        lanes={people}
        items={[
          {
            column: "todo",
            id: "1",
            // @ts-expect-error -- "casey" is not a lane of the board.
            lane: "casey",
            title: "Settle",
          },
        ]}
        cardLabel={(item) => item.id}
        renderCard={(item) => item.id}
      />
    );
    expect(element.type).toBe(Board);
  });

  test("give a board without lanes a move whose lane is undefined, and take items with any lane", () => {
    const element = (
      <Board
        aria-label="Work"
        columns={states}
        items={tickets}
        cardLabel={title}
        renderCard={title}
        onMove={(_item, to) => {
          expectTypeOf(to).toEqualTypeOf<BoardMove<State, never>>();
          expectTypeOf(to.lane).toEqualTypeOf<undefined>();
        }}
      />
    );
    expect(element.type).toBe(Board);
  });

  test("are plain strings for columns that come from data, which take any item", () => {
    const fromData: readonly BoardColumn[] = [{ id: "anything", title: "Anything" }];
    const items: readonly {
      readonly id: string;
      readonly column: string;
      readonly title: string;
    }[] = [];
    const element = (
      <Board
        aria-label="Work"
        columns={fromData}
        items={items}
        cardLabel={title}
        renderCard={title}
        onMove={(_item, to) => {
          expectTypeOf(to).toEqualTypeOf<BoardMove<string, never>>();
          expectTypeOf(to.column).toEqualTypeOf<string>();
        }}
      />
    );
    expect(element.type).toBe(Board);
  });
});
