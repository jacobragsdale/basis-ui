/* `vp run fixtures show`: what a fixture's body holds, read in an app of its own fixtures: an Arrow stream held as
 * `body_base64` and one in a `body_file`, a JSON list, a page of results holding one, and an object, which is printed as
 * it is; a column summed for each group, a column's values, and each line a mistyped name fails with. An operation's
 * id names its committed fixture before a record of `.fixtures/`. */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { tableFromArrays, tableToIPC } from "apache-arrow";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { fixturesTask } from "#preset/fixture-new.ts";

/** The positions an Arrow fixture holds: two desks, three sectors. */
const positions = tableToIPC(
  tableFromArrays({
    cusip: ["91282CJL6", "912810TV0", "3130AXQK7", "46647PCH7"],
    desk: ["Rates", "Rates", "Credit", "Credit"],
    market_value: Float64Array.from([10_000_000.5, 2_500_000, 7_250_000, 1_000_000.25]),
    sector: ["Treasury", "Treasury", "Agency", "Corporate"],
  }),
  "stream",
);

const trades = [
  { desk: "Rates", face: 25_000_000, trade_id: 1001 },
  { desk: "Credit", face: 5_000_000, trade_id: 1002 },
  { desk: "Rates", face: 15_000_000, trade_id: 1003 },
];

/** A fixture record of `operation`, asked as `GET path`, answered by `response`. */
function record(operation: string, requestPath: string, response: object): string {
  return JSON.stringify({
    format: "basis-ui-fixture/1",
    operation_id: operation,
    recorded_at: "2026-12-05T14:30:00Z",
    request: { method: "GET", path: requestPath },
    response: { status: 200, ...response },
  });
}

const arrow = "application/vnd.apache.arrow.stream";
const json = "application/json";

const root = mkdtempSync(path.join(tmpdir(), "basis-ui-fixture-show-"));
mkdirSync(path.join(root, "fixtures/data"), { recursive: true });
mkdirSync(path.join(root, ".fixtures"));
const files: Readonly<Record<string, string | Uint8Array>> = {
  "fixtures/bond.json": record("get_bond", "/bonds/91282CJL6", {
    body: { coupon_rate: 0.04125, cusip: "91282CJL6" },
    media_type: json,
  }),
  "fixtures/data/positions.arrows": positions,
  "fixtures/desk-positions.json": record("desk_positions", "/desks/rates/positions", {
    body_file: "data/positions.arrows",
    media_type: arrow,
  }),
  "fixtures/positions.json": record("positions", "/positions", {
    body_base64: Buffer.from(positions).toString("base64"),
    media_type: arrow,
  }),
  "fixtures/trades-page.json": record("trades_page", "/trades/page", {
    body: { data: trades, total: 3 },
    media_type: json,
  }),
  "fixtures/trades.json": record("list_trades", "/trades", { body: trades, media_type: json }),
  // A record exported from the API's run store, of an operation a committed fixture answers too.
  ".fixtures/get_bond-1.json": record("get_bond", "/bonds/912810TV0", {
    body: { coupon_rate: 0.045, cusip: "912810TV0" },
    media_type: json,
  }),
  // A record of an operation no committed fixture answers.
  ".fixtures/get_curve-1.json": record("get_curve", "/curves/ust", {
    body: { name: "UST" },
    media_type: json,
  }),
};
for (const [file, contents] of Object.entries(files)) {
  writeFileSync(path.join(root, file), contents);
}

afterAll(() => {
  rmSync(root, { force: true, recursive: true });
});

async function show(...args: string[]): Promise<string> {
  return fixturesTask(root, ["show", ...args]);
}

describe("vp run fixtures show", () => {
  test("prints an Arrow fixture's columns, its row count and its first rows", async () => {
    expect(await show("positions.json", "--rows", "2")).toBe(
      [
        "fixtures/positions.json answers GET /positions with 200: an Arrow stream, 4 rows of 4 columns.",
        "",
        "Columns:",
        "  cusip         Dictionary<Int32, Utf8>",
        "  desk          Dictionary<Int32, Utf8>",
        "  market_value  Float64",
        "  sector        Dictionary<Int32, Utf8>",
        "",
        "The first 2 rows:",
        "  cusip      desk   market_value  sector",
        "  91282CJL6  Rates    10000000.5  Treasury",
        "  912810TV0  Rates       2500000  Treasury",
      ].join("\n"),
    );
  });

  test("sums a column by a group, largest first, with the total, and reads a body file", async () => {
    expect(
      await show("desk_positions", "--sum", "market_value", "--by", "desk", "--rows", "0"),
    ).toContain(
      [
        "market_value summed by desk, 2 groups, largest first:",
        "  desk    rows   market_value",
        "  Rates      2   12,500,000.5",
        "  Credit     2   8,250,000.25",
        "  Total      4  20,750,000.75",
      ].join("\n"),
    );
    expect(await show("positions", "--sum", "market_value", "--rows", "0")).toContain(
      "market_value summed over every row:\n  20,750,000.75 in 4 rows",
    );
  });

  test("lists a column's values, or each group's", async () => {
    expect(await show("positions.json", "--distinct", "sector", "--rows", "0")).toContain(
      "sector's 3 values, most rows first:\n  sector     rows\n  Treasury      2\n  Agency        1\n  Corporate     1",
    );
    expect(
      await show("positions.json", "--distinct", "sector", "--by", "desk", "--rows", "0"),
    ).toContain("  desk    sector\n  Rates   1: Treasury\n  Credit  2: Agency, Corporate");
  });

  test("reads a JSON list, and the one list a page of results holds, the same way", async () => {
    expect(await show("trades.json", "--sum", "face", "--by", "desk")).toContain(
      "fixtures/trades.json answers GET /trades with 200: a JSON list, 3 rows of 3 columns.",
    );
    const page = await show("trades-page.json", "--rows", "1");
    expect(page).toContain("body.data, a JSON list, 3 rows of 3 columns.");
    expect(page).toContain(
      "The first row:\n  desk       face  trade_id\n  Rates  25000000      1001",
    );
  });

  test("prints any other body as JSON", async () => {
    expect(await show("bond")).toBe(
      'fixtures/bond.json answers GET /bonds/91282CJL6 with 200.\n\n{\n  "coupon_rate": 0.04125,\n  "cusip": "91282CJL6"\n}',
    );
  });

  test("by an operation's id, shows its committed fixture before a record of it, and else the record", async () => {
    expect(await show("get_bond")).toContain(
      "fixtures/bond.json answers GET /bonds/91282CJL6 with 200.",
    );
    expect(await show("get_curve")).toContain(
      ".fixtures/get_curve-1.json answers GET /curves/ust with 200.",
    );
  });

  const refusals: readonly (readonly [readonly string[], string])[] = [
    [
      ["position.json"],
      "ERROR vp run fixtures show found no fixture position.json: name a file in fixtures/ or an operation's id, such as bond.json, desk-positions.json, positions.json, trades-page.json, trades.json.",
    ],
    [
      ["positions.json", "--sum", "desk"],
      "ERROR --sum desk names a column of Dictionary<Int32, Utf8>, which does not add up: give a number column of fixtures/positions.json, such as market_value.",
    ],
    [
      ["positions.json", "--sum", "market_value", "--by", "book"],
      "ERROR --by book names no column of fixtures/positions.json: give one of cusip, desk, market_value, sector.",
    ],
    [
      ["bond.json", "--distinct", "cusip"],
      "ERROR fixtures/bond.json's body is no list of rows, so it has no column to add or list: show it without --sum and --distinct.",
    ],
    [
      [],
      "ERROR vp run fixtures show needs a fixture: run vp run fixtures show NAME, a fixture's file in fixtures/ or its operation's id, with --sum COLUMN to add a column, --by COLUMN[,COLUMN] to group the rows, --distinct COLUMN for a column's values and --rows N for more of the first rows, such as vp run fixtures show positions.json.",
    ],
  ];

  test.each(refusals)("fails with one line naming what there is: %j", async (args, line) => {
    await expect(show(...args)).rejects.toThrow(line);
  });
});
