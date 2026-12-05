// @vitest-environment happy-dom
/* A signed number outside `Num`: `numberText`'s `signed`, and a DataTable numeric column's, which shows a change such
 * as a day's P&L as `<Formatted signed />` does, its sign written, a gain and a loss in their colours and zero in
 * neither, and which the filter matches with its sign. */

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vite-plus/test";

import { formattedText } from "#components/formatted-text.ts";
import { DataTable, Formatted, Num, numberText } from "#index.ts";
import type { DataTableColumn } from "#index.ts";

afterEach(cleanup);

describe("numberText's signed", () => {
  test.each([
    { format: { signed: true }, name: "a gain takes a plus sign", text: "+0.25", value: 0.25 },
    { format: { signed: true }, name: "a loss keeps its minus", text: "-1,250.50", value: -1250.5 },
    { format: { signed: true }, name: "zero takes neither", text: "0", value: 0 },
    {
      format: { signed: true },
      name: "a value that rounds to zero takes neither",
      text: "0.00",
      value: -0.001,
    },
    {
      format: { negative: "parentheses", signed: true },
      name: "a loss in parentheses keeps them",
      text: "(12.50)",
      value: -12.5,
    },
    {
      format: { abbreviate: "M", signed: true },
      name: "an abbreviated gain",
      text: "+1.5M",
      value: 1_500_000,
    },
    { format: {}, name: "unsigned, a gain has no sign", text: "0.25", value: 0.25 },
  ] as const)("$name", ({ value, format, text }) => {
    expect(numberText(value, format)).toBe(text);
  });

  test("a missing value shows the formatter's null text, with no sign", () => {
    expect(numberText(null, { signed: true })).toBe("");
  });
});

describe("a whole number", () => {
  test("Num shows it with no decimals, and Formatted with its format's, or two", () => {
    render(
      <>
        <Num id="num" value={58} />
        <Num id="fraction" value={58.5} />
        <Formatted id="unformatted" value={58} />
        <Formatted id="number" value={58} format={{ kind: "number" }} />
        <Formatted id="none" value={58} format={{ decimals: 0, kind: "number" }} />
      </>,
    );
    expect(
      ["num", "fraction", "unformatted", "number", "none"].map(
        (id) => document.querySelector(`#${id}`)?.textContent,
      ),
    ).toStrictEqual(["58", "58.50", "58.00", "58.00", "58"]);
  });
});

describe("formattedText's signed", () => {
  test.each([
    {
      format: { decimals: 4, kind: "price" },
      name: "a price change",
      text: "+0.0156",
      value: 0.015625,
    },
    {
      format: { decimals: 0, kind: "bps" },
      name: "a change in basis points",
      text: "+25\u00A0bp",
      value: 0.0025,
    },
    {
      format: { currency: "USD", kind: "money" },
      name: "a loss in money",
      text: "-$1,250.00",
      value: -1250,
    },
    {
      format: { currency: "USD", kind: "money" },
      name: "a gain in money",
      text: "+$1,250.00",
      value: 1250,
    },
    { format: { kind: "pct" }, name: "a rate's change", text: "+0.05%", value: 0.0005 },
  ] as const)("$name", ({ value, format, text }) => {
    expect(formattedText(value, format, true)).toBe(text);
  });
});

interface Change {
  readonly cusip: string;
  readonly change: number;
}

const changes: readonly Change[] = [
  { change: 0.25, cusip: "91282CRF0" },
  { change: -0.5, cusip: "91282CRM5" },
  { change: 0, cusip: "91282CRT0" },
];

/** The table's columns: the CUSIP, and the change, `signed` or not. */
function columnsOf(signed?: boolean): readonly DataTableColumn<Change>[] {
  return [
    { header: "CUSIP", id: "cusip", identifier: true, value: (row) => row.cusip },
    {
      format: { decimals: 2, kind: "price" },
      header: "Change",
      id: "change",
      signed,
      value: (row) => row.change,
      variant: "numeric",
    },
  ];
}

const columns = columnsOf(true);

/** The text and the direction of each cell of the Change column, top to bottom. */
function changeCells(): readonly (readonly [string, string | null])[] {
  const table = screen.getByRole("table", { name: "Price changes" });
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => {
      const [, cell] = within(row).getAllByRole("cell");
      const span = cell?.querySelector<HTMLElement>("[data-direction]");
      return [cell?.textContent ?? "", span?.dataset["direction"] ?? null] as const;
    });
}

describe("a signed DataTable column", () => {
  test("writes each change's sign, colours a gain and a loss, and leaves zero plain", () => {
    render(
      <DataTable
        label="Price changes"
        columns={columns}
        data={changes}
        getRowId={(row) => row.cusip}
      />,
    );
    expect(changeCells()).toStrictEqual([
      ["+0.25", "gain"],
      ["-0.50", "loss"],
      ["0.00", "none"],
    ]);
    const table = screen.getByRole("table", { name: "Price changes" });
    expect(within(table).getByText("+0.25").className).toBe("text-gain");
    expect(within(table).getByText("-0.50").className).toBe("text-loss");
    expect(within(table).getByText("0.00").className).toBe("");
  });

  test("is matched by the filter with its sign, as the cell shows it", async () => {
    render(
      <DataTable
        label="Price changes"
        columns={columns}
        data={changes}
        getRowId={(row) => row.cusip}
      />,
    );
    await userEvent.type(screen.getByRole("searchbox", { name: "Filter Price changes" }), "+0.25");
    await waitFor(() => {
      expect(changeCells()).toStrictEqual([["+0.25", "gain"]]);
    });
  });

  test("shows a column that is not signed as before, with no sign and no colour", () => {
    const plain = columnsOf();
    render(
      <DataTable
        label="Price changes"
        columns={plain}
        data={changes}
        getRowId={(row) => row.cusip}
      />,
    );
    expect(changeCells()).toStrictEqual([
      ["0.25", null],
      ["-0.50", null],
      ["0.00", null],
    ]);
  });
});
