/* filterRows' types: each filter's field gives what its kind compares, so a number range's field is a number and a
 * date range's a date or its ISO 8601 text. `vp check` type-checks this file, so each `@ts-expect-error` is an
 * assertion that the line does not compile; the test runs the fields that do. */

import { describe, expect, test } from "vite-plus/test";

import { defineFilters } from "#components/filter-definitions.ts";
import { filterRows } from "#components/filter-rows.ts";
import type { FilterFields } from "#components/filter-rows.ts";

const tradeFilters = defineFilters({
  desks: { kind: "multiChoice", label: "Desks", options: ["UST", "IG"] },
  issuer: { kind: "text", label: "Issuer" },
  par: { kind: "numberRange", label: "Par" },
  settles: { kind: "dateRange", label: "Settles" },
});

interface Trade {
  readonly issuer: string;
  readonly desks: readonly string[];
  readonly par: number | null;
  readonly settles: Temporal.PlainDate;
  readonly traded: string;
}

type TradeFields = FilterFields<Trade, typeof tradeFilters>;

const trades: readonly Trade[] = [
  {
    desks: ["UST"],
    issuer: "US Treasury",
    par: 5_000_000,
    settles: Temporal.PlainDate.from("2026-12-07"),
    traded: "2026-12-04T15:00:00Z",
  },
];

// @ts-expect-error -- a text filter compares text, not a number.
const issuerByPar: TradeFields["issuer"] = (row) => row.par;

describe("a filter's field", () => {
  test("gives what its kind compares", () => {
    const fields: TradeFields = {
      desks: (row) => row.desks,
      issuer: (row) => row.issuer,
      par: (row) => row.par,
      settles: (row) => row.settles,
    };
    const byInstant: TradeFields = {
      ...fields,
      settles: (row) => row.traded,
    };
    const values = { par: { min: 1_000_000 }, settles: { end: "2026-12-31", start: "2026-12-01" } };
    expect(filterRows(trades, { fields, filters: tradeFilters, values })).toStrictEqual(trades);
    expect(filterRows(trades, { fields: byInstant, filters: tradeFilters, values })).toStrictEqual(
      trades,
    );
  });

  test("does not compile when it gives what its kind does not compare", () => {
    const fields: TradeFields = {
      desks: (row) => row.desks,
      issuer: (row) => row.issuer,
      // @ts-expect-error -- a number range compares a number, never its text.
      par: (row) => String(row.par),
      // @ts-expect-error -- a date range compares a date or its text, not a number.
      settles: (row) => row.par,
    };
    expect([fields, issuerByPar]).toHaveLength(2);
  });
});
