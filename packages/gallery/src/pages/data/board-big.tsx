/* A desk's 300 settlement tickets on a board of five states and four desks, whose cards move, for the main thread's
 * budget (main-thread.test.tsx): each card draws its id, its title and its par in a badge, as a desk's board does. */

import { Badge, Board } from "@basis/ui";
import type { ReactElement } from "react";

import { desks, settlements, tickets } from "./board-test-data.ts";
import type { Ticket } from "./board-test-data.ts";

function TicketCard({ ticket }: { readonly ticket: Ticket }): ReactElement {
  return (
    <span className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground tabular-nums">{ticket.id}</span>{" "}
      <span>{ticket.title}</span> <Badge variant="outline">{ticket.par}</Badge>
    </span>
  );
}

function moveNothing(): void {
  // The budget's tests drag over cells and drop nowhere.
}

/** The 300 tickets on a board 40 rem high, which scrolls. */
function BigBoard(): ReactElement {
  return (
    <Board
      aria-label="Settlements"
      className="h-160"
      columns={settlements}
      lanes={desks}
      items={tickets}
      cardLabel={(ticket) => `${ticket.id} ${ticket.title}`}
      renderCard={(ticket) => <TicketCard ticket={ticket} />}
      onMove={moveNothing}
    />
  );
}

export { BigBoard };
