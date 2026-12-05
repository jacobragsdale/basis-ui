/* `vp run new` on the desk's document (scaffold-desk-api.ts) for what round 2 of the trials (step 9.26) rewrote by
 * hand in what it wrote: an edit form that opens on the record its GET reads, a table's row key, a page titled with its
 * record's key, and the API's descriptions kept out of a field's help. The app's fixtures, lint, types and tests then
 * pass on what it wrote. */

import { readFileSync, rmSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

import { clientScript, makeDeskApp, runIn } from "./scaffold-desk-app.ts";
import type { Run } from "./scaffold-desk-app.ts";

/** What the app's checks take at most, on a machine running the other test files. */
const appTimeout = 300_000;

let app = "";

/** A file the app holds, as text. */
function read(file: string): string {
  return readFileSync(path.join(app, file), "utf8");
}

const runs: Run[] = [];

beforeAll(async () => {
  app = makeDeskApp();
  runs.push(
    await runIn(app, clientScript, "pull"),
    // An edit form before any fixture of its GET, which writes one of the record.
    await runIn(
      app,
      "new",
      "form",
      "amend-trade",
      "--operation",
      "amend_trade",
      "--path",
      "/trades/$tradeId/amend",
    ),
    await runIn(app, "new", "page", "trade", "--operation", "get_trade"),
    await runIn(app, "new", "table", "trades", "--operation", "list_trades"),
    // A second edit form of the same record, which opens on the fixture the first wrote.
    await runIn(
      app,
      "new",
      "form",
      "reprice-trade",
      "--operation",
      "amend_trade",
      "--path",
      "/trades/$tradeId/reprice",
    ),
    await runIn(app, "new", "form", "book-trade", "--operation", "book_trade"),
  );
}, appTimeout);

afterAll(() => {
  rmSync(app, { force: true, recursive: true });
});

test("scaffolds a page, a table and three forms", () => {
  expect(runs.map(({ status, stderr }) => ({ status, stderr }))).toStrictEqual(
    runs.map(() => ({ status: 0, stderr: "" })),
  );
});

describe("vp run new on what round 2's trials rewrote by hand", () => {
  test("opens an edit form on the record its GET reads, its version out of sight and sent back", () => {
    const page = read("src/pages/amend-trade.tsx");
    expect(page).toContain("const current = useGetTrade(Number(tradeId));");
    expect(page).toMatch(
      /<AmendTradeForm key=\{response\.data\.version\} value=\{response\.data\} \/>/u,
    );
    expect(page).toContain("const formSchema = TradeAmendment.omit({ version: true }).extend({");
    // The trade's own values, the price one it may hold as null, and the reason, which it does not hold, empty.
    expect(page).toMatch(
      /const opened: z\.input<typeof formSchema> = \{\s+cutoff: value\.cutoff,\s+memo: value\.memo \?\? undefined,\s+price: value\.price \?\? null,\s+reason: "",\s+side: value\.side,\s+\};/u,
    );
    expect(page).toContain(
      "data: TradeAmendment.parse(filled({ ...data, version: value.version })),",
    );
    expect(page).not.toContain('id="amend-trade-version"');
    expect(page).toContain(
      '<FormPrice32Field id="amend-trade-price" label="Price" field={field} />',
    );
  });

  test("tests an edit form by opening it on the fixture's record and saving", () => {
    expect(runs[1]?.stdout).toContain(
      "Wrote src/pages/amend-trade.tsx, src/pages/amend-trade.test.ts, fixtures/amend-trade.json and fixtures/amend-trade-current.json,",
    );
    expect(runs[1]?.stdout).toContain("vp run shot /trades/12/amend");
    expect(runs[4]?.stdout).toContain(
      "fixtures/amend-trade-current.json answers GET /trades/12 already, so the form opens on it and vp run new wrote no fixture of the record.",
    );
    const written = read("src/pages/amend-trade.test.ts");
    expect(written).toContain("getGetTradeMockHandler({");
    expect(written).toContain(
      'test("the amend trade form opens on the record and sends it", async () => {',
    );
    // The trader types only the reason; the rest, the version among them, is the trade's.
    expect(written).toContain('user.type(form.getByLabelText("Reason"), ');
    expect(written).not.toContain('getByLabelText("Price")');
    expect(written).toMatch(/expect\(sent\)\.toStrictEqual\(\[\s*\{\s*version: /u);
  });

  test("fails with the fix on a change of a record no GET reads", async () => {
    const run = await runIn(app, "new", "form", "desk-limit", "--operation", "set_desk_limit");
    expect(run.stderr.trim()).toBe(
      "ERROR operation set_desk_limit (PUT /desks/{desk_id}/limit) changes one record, and openapi.json has no GET at /desks/{desk_id}/limit, or one that answers a DeskLimit, that reads it, so its form cannot open on the record: add that GET to the API, or write the form by hand.",
    );
  });

  test("keeps the API's descriptions out of a field's help, in a comment above it", () => {
    const page = read("src/pages/book-trade.tsx");
    expect(page).not.toContain("description=");
    expect(page).toContain(
      `{/* The API's description, for its clients rather than the user: The side of the trade, "BUY" or "SELL", as {side} reads it <here>. */}`,
    );
  });

  test("names a table's row by the key its GET of one row takes, and says so", () => {
    const page = read("src/pages/trades.tsx");
    expect(page).toContain(
      "/** A row's key: its trade_id, since GET /trades/{trade_id} reads one by it. */\nfunction rowKey(row: Trade): string {\n  return String(row.trade_id);\n}",
    );
  });

  test("titles a page of one record, and its breadcrumb, with the record's key", () => {
    const page = read("src/pages/trade.tsx");
    expect(page).toContain(
      `const title = \`Trade \${detail.data === undefined ? tradeId : String(detail.data.data.trade_id)}\`;`,
    );
    expect(page).toContain("<Page title={title} breadcrumb={title}>");
    expect(read("src/pages/trade.test.ts")).toMatch(
      /findByRole\("heading", \{ name: "Trade \d+" \}\)/u,
    );
  });
});

test(
  "passes the app's checks as written: its fixtures, lint, types and tests",
  async () => {
    const checked = await runIn(
      app,
      "verify",
      "--stage",
      "fixtures",
      "--stage",
      "lint",
      "--stage",
      "types",
      "--stage",
      "tests",
    );
    expect(`${checked.stdout}\n${checked.stderr}`).toMatch(
      /^vp run verify passed 4 of 4 stages in [\d.]+ s\.$/mu,
    );
    expect(checked.status).toBe(0);
  },
  appTimeout,
);
