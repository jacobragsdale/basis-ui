/* A small board the Board tests render directly, with their own spies: four tickets in three states, with a lane for
 * each of two people when asked, which keeps its moves in its own state, as an app keeps them until its API answers. */

import { Board } from "@basis/ui";
import type { BoardColumn, BoardItem, BoardLane, BoardMove, BoardProps } from "@basis/ui";
import { useState } from "react";
import type { ReactElement } from "react";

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

const tickets: readonly Ticket[] = [
  { column: "todo", id: "1", lane: "avery", title: "Index the batch" },
  { column: "todo", id: "2", lane: "avery", title: "Retry the feed" },
  { column: "doing", id: "3", lane: "blake", title: "Rework the loader" },
  { column: "done", id: "4", lane: "blake", title: "Fix the imports" },
];

type HarnessProps = Partial<
  Pick<BoardProps<Ticket, State, Person>, "canMove" | "onOpen" | "onSelect" | "selected">
> & {
  /** Called with each move; the board is read only without it. */
  readonly onMove?: ((ticket: Ticket, to: BoardMove<State, Person>) => void) | undefined;
  /** Whether the board has a lane for each person. */
  readonly withLanes?: boolean;
};

/** The tickets on a board named "Tickets", moved in its own state, and the spies the test passes. */
function Harness({ onMove, withLanes = false, ...props }: HarnessProps): ReactElement {
  const [items, setItems] = useState(tickets);
  return (
    <Board
      aria-label="Tickets"
      columns={states}
      lanes={withLanes ? people : undefined}
      items={items}
      cardLabel={(ticket) => ticket.title}
      renderCard={(ticket) => ticket.title}
      onMove={
        onMove === undefined
          ? undefined
          : (ticket, to) => {
              onMove(ticket, to);
              setItems((before) =>
                before.map((each) =>
                  each.id === ticket.id
                    ? { ...each, column: to.column, lane: to.lane ?? each.lane }
                    : each,
                ),
              );
            }
      }
      {...props}
    />
  );
}

export { Harness };
