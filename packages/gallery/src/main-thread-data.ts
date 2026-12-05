/* The data main-thread.test.tsx's pages hold, each as a desk would have it: positions at DataTable's row cap, with
 * their actions; 2,000 trades with two money columns and their filters; and a file of 10,000 positions for
 * FileImport. */

import type { DataTableColumn, DataTableRowAction, FilterFields } from "@basis/ui";
import { defineFilters } from "@basis/ui";

import { positions } from "#pages/data/fixtures.ts";
import type { Position } from "#pages/data/fixtures.ts";

/** DataTable's cap, the rows each table here holds. */
const rowCap = 2000;
/** FileImport's own cap, the rows its file holds. */
const importRows = 10_000;

/** `rowCap` positions, each with its own id. */
const capped: readonly Position[] = Array.from(
  { length: rowCap },
  (_unused, index) => index,
).flatMap((index) => {
  const position = positions[index % positions.length];
  return position === undefined ? [] : [{ ...position, id: `p${String(index)}` }];
});

/** What an action does here: the test never runs one. */
function nothing(): void {
  // The menu is never opened.
}

/** A position's actions, as a desk's table lists them. */
function actionsFor(row: Position): readonly DataTableRowAction[] {
  return [
    { label: "View position", onSelect: nothing },
    { disabled: !row.settled, label: "Close position", onSelect: nothing },
  ];
}

interface Trade {
  readonly id: string;
  readonly issuer: string;
  readonly desk: "UST" | "Agency" | "IG";
  readonly face: number;
  readonly proceeds: number;
  readonly price: number;
}

/** Five issuers, of which only Qualcomm holds a "q", so a filter of "q" keeps one trade in five. */
const issuers = ["US Treasury", "Fannie Mae", "Apple Inc", "Qualcomm", "Microsoft"] as const;
const desks = ["UST", "Agency", "IG"] as const;
/** Spreads the trades' figures, so the sort has work to do. */
const spread = { face: 7919, price: 37, proceeds: 104_729 } as const;
const faceUnit = 1000;
/** A trade's id, as T-00042. */
const idDigits = 5;
const priceBase = 95;
const priceSteps = 32;

/** The trades, each with its own id and figures that do not follow its place. */
const trades: readonly Trade[] = Array.from({ length: rowCap }, (_unused, index) => ({
  desk: desks[index % desks.length] ?? "UST",
  face: ((index * spread.face) % rowCap) * faceUnit,
  id: `T-${String(index).padStart(idDigits, "0")}`,
  issuer: issuers[index % issuers.length] ?? "US Treasury",
  price: priceBase + ((index * spread.price) % priceSteps) / priceSteps,
  proceeds: (index * spread.proceeds) % (rowCap * faceUnit),
}));

/** Trades filtered by "q", one in five: the status line a test waits for. */
const qualcommTrades = trades.filter((trade) => trade.issuer === "Qualcomm").length;

const tradeColumns: readonly DataTableColumn<Trade>[] = [
  { header: "Trade", id: "id", identifier: true, value: (row) => row.id },
  { header: "Issuer", id: "issuer", value: (row) => row.issuer },
  { header: "Desk", id: "desk", value: (row) => row.desk },
  {
    format: { currency: "USD", decimals: 0, kind: "money" },
    header: "Face",
    id: "face",
    value: (row) => row.face,
    variant: "numeric",
  },
  {
    format: { currency: "EUR", kind: "money" },
    header: "Proceeds",
    id: "proceeds",
    value: (row) => row.proceeds,
    variant: "numeric",
  },
  {
    format: { kind: "price32", step: "eighth" },
    header: "Price",
    id: "price",
    value: (row) => row.price,
    variant: "numeric",
  },
];

const tradeFilters = defineFilters({
  issuer: { kind: "text", label: "Issuer", placeholder: "Search issuers" },
  desks: { kind: "multiChoice", label: "Desks", options: ["UST", "Agency", "IG"] },
});

const tradeFields: FilterFields<Trade, typeof tradeFilters> = {
  desks: (trade) => trade.desk,
  issuer: (trade) => trade.issuer,
};

const importHeader = ["CUSIP", "Book", "Par amount", "Price"] as const;
const importBooks = ["Rates", "Agency", "Credit"] as const;
const importPrices = ["99.515625", "100.5", "101.25", "98"] as const;

/** A row of the positions file, by its place. */
function importRow(index: number): readonly string[] {
  return [
    "91282CRF0",
    importBooks[index % importBooks.length] ?? "Rates",
    `${String((index % rowCap) + 1)}M`,
    importPrices[index % importPrices.length] ?? "100",
  ];
}

/** The positions file's rows, under its header. */
const importTable: readonly (readonly string[])[] = [
  importHeader,
  ...Array.from({ length: importRows }, (_unused, index) => importRow(index)),
];

/** The positions file as CSV. */
function importCsv(): File {
  const lines = importTable.map((row) => row.join(","));
  return new File([lines.join("\r\n")], "positions.csv", { type: "text/csv" });
}

export {
  actionsFor,
  capped,
  importCsv,
  importRows,
  importTable,
  nothing,
  qualcommTrades,
  rowCap,
  tradeColumns,
  tradeFields,
  tradeFilters,
  trades,
};
export type { Trade };
