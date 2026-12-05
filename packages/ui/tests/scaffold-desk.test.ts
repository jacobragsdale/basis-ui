/* `vp run new` on the desk's document (scaffold-desk-api.ts), in an app from the template with a nested layout and
 * packages/example's node_modules: each kind of page, from operations unlike the example's, then the app's own
 * fixtures, lint, types and tests, in a Node DOM, pass on what was written, its generated client and mocks included. */

import { readFileSync, rmSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { clientScript, makeDeskApp, runIn, template } from "./scaffold-desk-app.ts";
import type { Run } from "./scaffold-desk-app.ts";

/** What the app's checks take at most, on a machine running the other test files. */
const appTimeout = 300_000;

const manifestSchema = z.looseObject({ dependencies: z.record(z.string(), z.string()) });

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
    await runIn(app, "new", "table", "orders", "--operation", "list_orders"),
    await runIn(app, "new", "page", "trade", "--operation", "get_trade"),
    await runIn(app, "new", "form", "book-trade", "--operation", "book_trade"),
    await runIn(app, "new", "page", "latest-page", "--operation", "latest_trade_page"),
    await runIn(app, "new", "page", "note", "--operation", "latest_desk_note"),
    // A form named after one of its fields, whose label is then the form's own name too.
    await runIn(app, "new", "form", "settle", "--operation", "book_trade"),
  );
}, appTimeout);

afterAll(() => {
  rmSync(app, { force: true, recursive: true });
});

describe("vp run new on the desk's document", () => {
  test("generates the client and scaffolds a table, three pages and two forms", () => {
    expect(runs.map(({ status, stderr }) => ({ status, stderr }))).toStrictEqual(
      runs.map(() => ({ status: 0, stderr: "" })),
    );
  });

  test("passes a route's parameter to the hook as the type the API declares", () => {
    expect(read("src/pages/trade.tsx")).toContain("useGetTrade(Number(tradeId))");
    expect(read("src/pages/orders.tsx")).toContain("useListOrders(sideOf(side))");
    // The body may leave notes out, so the form drops the fields left empty before the body's schema reads them.
    expect(read("src/pages/book-trade.tsx")).toContain(
      "sending.mutateAsync({ deskId: Number(deskId), data: TradeRequest.parse(filled(data)) })",
    );
  });

  test("binds a time, a list of choices, a price in 32nds and long text to step 9.7's form fields", () => {
    const form = read("src/pages/book-trade.tsx");
    expect(form).toContain(
      '<FormTimeField id="book-trade-cutoff" label="Cutoff" seconds field={field} />',
    );
    expect(form).toMatch(
      /<FormMultiSelectField\s+id="book-trade-books"\s+label="Books"\s+options=/u,
    );
    expect(form).toContain(
      '<FormPrice32Field id="book-trade-price" label="Price" field={field} />',
    );
    expect(form).toContain("price: price32Schema().pipe(TradeRequest.shape.price),");
    expect(form).toContain('<FormTextareaField id="book-trade-notes"');
    expect(form).toMatch(/<FormTextareaField\s+id="book-trade-instructions"/u);
    expect(form).toContain("books: [],");
    // The form holds the books in its options' order, whatever order the fixture names them in.
    expect(read("src/pages/book-trade.test.ts")).toContain('books: ["RATES", "CREDIT"]');
  });

  test("names a row by its whole value when no column is unique", () => {
    expect(read("src/pages/orders.tsx")).toContain("getRowId={(row) => JSON.stringify(row)}");
  });

  test("adds each route to the root's own children, past the layout's and the comment", () => {
    expect(read("src/routes.ts")).toContain(
      "adminRoute.addChildren([usersRoute]),\n  auditRoute,\n  ordersRoute,\n  tradeRoute,\n  bookTradeRoute,\n  latestPageRoute,\n  noteRoute,\n  settleRoute,\n  // The audit log",
    );
  });

  test("names the form's dependency when the app lacks it, and the template has it", () => {
    expect(runs[3]?.stdout).toContain("  vp add @tanstack/react-form\n");
    expect(runs[2]?.stdout).not.toContain("vp add");
    const text = readFileSync(path.join(template, "package.json"), "utf8");
    const manifest = manifestSchema.parse(JSON.parse(text));
    expect(Object.keys(manifest.dependencies)).toContain("@tanstack/react-form");
  });

  test("takes a page's test from a fixture that answers its request, which no schema example could make", () => {
    expect(runs[5]?.stdout).toContain(
      "fixtures/desk-note.json answers GET /desk-notes/latest already, so vp run new wrote no fixture of its own.",
    );
    expect(read("src/pages/note.test.ts")).toContain('"Rates desk closes early."');
  });

  test("generates mocks that leave a property out of required out, rather than set it to undefined", () => {
    const mocks = read("src/api/generated/client.msw.ts");
    expect(mocks).toContain("...faker.helpers.arrayElement([{ notes: faker.string.alpha(");
    // One that may also be null orval always writes, as text or null, which its type takes.
    expect(mocks).toMatch(
      /memo: faker\.helpers\.arrayElement\(\[faker\.string\.alpha\([^\]]*\),null,\]\)/u,
    );
    expect(mocks).not.toContain(", undefined])");
  });

  test("mocks every string format orval's Zod output checks, and a pattern, with text it accepts", () => {
    const mocks = read("src/api/generated/client.msw.ts");
    expect(mocks).toContain("time: faker.date.anytime().toISOString().slice(11, 19)");
    expect(mocks).toContain('code: faker.helpers.arrayElement(["AAA-00","ZZZ-99"])');
    // Only the desk note's lookahead, which no text the preset makes can match, is left to orval's own mock.
    expect([...new Set(mocks.match(/fromRegExp\("[^"]*"\)/gu))]).toStrictEqual([
      'fromRegExp("^(?!N)[A-Z]{3}$")',
    ]);
    expect(read("src/api/generated/model/formats.zod.ts")).toContain('"uuid": zod.uuid()');
  });

  test("imports a model by the name orval gives it", () => {
    expect(read("src/pages/latest-page.tsx")).toContain("PageTrade");
  });
});

describe("what it writes on the desk's document", () => {
  test("finds a form's fields within the form, whose name may be a field's label", () => {
    const written = read("src/pages/settle.test.ts");
    expect(written).toContain(
      'const form = within(await screen.findByRole("form", { name: "Settle" }));',
    );
    expect(written).toContain('await user.type(form.getByLabelText("Settle"), ');
    expect(written).not.toContain("screen.getByLabelText");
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
});
