/* What the Board tests share: a desk's 300 tickets on five states and four desks, which the main thread's budget
 * measures, the names a test finds their cards and cells by, and a drag event the test sends itself, since a drag's
 * steps, one by one, are what a test of a drag's cost needs. */

import type { BoardColumn, BoardItem, BoardLane } from "@basis/ui";

type Settlement = "new" | "booked" | "checked" | "settling" | "settled";
type Desk = "rates" | "credit" | "agency" | "munis";

interface Ticket extends BoardItem<Settlement, Desk> {
  readonly title: string;
  readonly par: string;
}

/** The board's columns, the states of a trade's settlement. */
const settlements: readonly BoardColumn<Settlement>[] = [
  { id: "new", title: "New" },
  { id: "booked", title: "Booked" },
  { id: "checked", title: "Checked" },
  { id: "settling", title: "Settling" },
  { id: "settled", title: "Settled" },
];

/** The board's lanes, a desk each. */
const desks: readonly BoardLane<Desk>[] = [
  { id: "rates", title: "Rates" },
  { id: "credit", title: "Credit" },
  { id: "agency", title: "Agency" },
  { id: "munis", title: "Munis" },
];

const settlementIds: readonly Settlement[] = settlements.map((column) => column.id);
const deskIds: readonly Desk[] = desks.map((lane) => lane.id);
const ticketCount = 300;

/** 300 tickets, a column each in turn and 75 to a desk, 15 to a cell: ticket 0 is in Rates' New, with ticket 5 under
 * it. */
const tickets: readonly Ticket[] = Array.from({ length: ticketCount }, (_unused, index) => ({
  column: settlementIds[index % settlementIds.length] ?? "new",
  id: `T${String(index)}`,
  lane: deskIds[Math.floor((index * deskIds.length) / ticketCount)] ?? "rates",
  par: "5,000,000",
  title: `Settle the batch ${String(index)}`,
}));

/** A ticket card's accessible name, its text: its id, its title and its par. */
function ticketName(index: number): string {
  return `T${String(index)} Settle the batch ${String(index)} 5,000,000`;
}

/** A cell's accessible name: its desk's title and its column's, by their indexes. */
function cellName(desk: number, column: number): string {
  return `${desks[desk]?.title ?? ""}, ${settlements[column]?.title ?? ""}`;
}

/** Sends a drag event of the browser's to `target`, as a card dragged over the board would: `related` is the element
 * a dragleave leaves for. */
function dragEvent(
  target: Element,
  type: "dragend" | "dragleave" | "dragover" | "dragstart",
  init: { readonly data: DataTransfer; readonly related?: Element | undefined },
): void {
  target.dispatchEvent(
    new DragEvent(type, {
      bubbles: true,
      cancelable: true,
      dataTransfer: init.data,
      relatedTarget: init.related ?? null,
    }),
  );
}

export { cellName, desks, dragEvent, settlements, ticketName, tickets };
export type { Ticket };
