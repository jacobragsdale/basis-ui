/* `vp run docs`, run as the preset runs it: Node on src/preset/tasks.ts, in an app's root. The app is a temporary
 * folder with this package linked in as `node_modules/@basis/ui`, as an installed app has it, so the task reads the
 * README and the catalogue an app reads, with an API document and a generated client of its own. Its errors are tested
 * in preset-errors.test.ts. */

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { catalogueSchema } from "#catalogue/format.ts";

import { writeApi } from "./docs-api-fixture.ts";
import { uiVersion } from "./ui-version.ts";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const script = path.join(packageRoot, "src/preset/tasks.ts");

const app = mkdtempSync(path.join(tmpdir(), "basis-ui-docs-"));
mkdirSync(path.join(app, "node_modules/@basis"), { recursive: true });
symlinkSync(packageRoot, path.join(app, "node_modules/@basis/ui"), "junction");
writeFileSync(
  path.join(app, "package.json"),
  JSON.stringify({ dependencies: { "@basis/ui": uiVersion }, name: "app" }),
);

writeApi(app);

afterAll(() => {
  rmSync(app, { force: true, recursive: true });
});

function run(...args: string[]): {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
} {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: app, encoding: "utf8" });
  return { status: result.status, stderr: result.stderr, stdout: result.stdout };
}

/** `text` with every run of whitespace one space, so a description reads whole across the lines it wraps over. */
function flat(text: string): string {
  return text.replaceAll(/\s+/gu, " ");
}

const catalogueText = readFileSync(path.join(packageRoot, "catalogue.json"), "utf8");
const catalogue = catalogueSchema.parse(JSON.parse(catalogueText));

/* Each test starts Node on the task once or more, a second or so each, and a busy runner takes several: five seconds,
 * Vitest's default, was passed on CI by the test that runs it four times. */
describe("vp run docs", { timeout: 30_000 }, () => {
  test("lists the installed README's sections and each family's main component, and prints a page by its slug", () => {
    const listing = run("docs");
    expect(listing.stdout).toContain("ui/calling-the-api");
    expect(listing.stdout).toMatch(/^ {2}DataTable +A table of a few hundred rows/mu);
    const page = run("docs", "calling-the-api");
    expect(page.stdout.startsWith("## Calling the API\n")).toBe(true);
    expect(page.stdout).not.toContain("\n## ");
  });

  test("prints one component from the installed catalogue, with its Base UI props", () => {
    const select = run("docs", "Select");
    expect(select.status).toBe(0);
    expect(select.stdout.split("\n", 1)[0]).toBe(
      'Select, a component from @basis/ui: import { Select } from "@basis/ui";',
    );
    expect(select.stdout).toMatch(/^ {2}onValueChange\?: /mu);
    expect(select.stdout).toContain("Example:");
  });

  test("prints every prop's and field's description whole, and its type, in the view of one entry", () => {
    for (const name of ["Num", "DataTable", "DataTableColumn", "Select"]) {
      const entry =
        catalogue.components.find((one) => one.name === name) ??
        catalogue.types.find((one) => one.name === name);
      const props = entry !== undefined && "props" in entry ? entry.props : (entry?.fields ?? []);
      const shown = flat(run("docs", name).stdout);
      expect(props.length, name).toBeGreaterThan(0);
      for (const prop of props) {
        expect(shown, `${name}.${prop.name}`).toContain(flat(prop.description));
        expect(shown, `${name}.${prop.name}`).toContain(
          flat(prop.type.replace(/ \| undefined$/u, "")),
        );
      }
    }
  });

  test("prints a hook, a type and a module, and any of them as JSON", () => {
    expect(run("docs", "numberText").stdout).toContain("numberText, a function from @basis/ui");
    expect(run("docs", "DataTableColumn").stdout).toContain("Fields:");
    expect(run("docs", "dates").stdout).toContain("settlementDate");
    const json: unknown = JSON.parse(run("docs", "useSession", "--json").stdout);
    expect(json).toMatchObject({ kind: "hook", module: "@basis/ui", name: "useSession" });
  });

  test("says that an entry is parallax's when the app has not installed it", () => {
    expect(run("docs", "Grid").stdout.split("\n", 1)[0]).toBe(
      "@basis/parallax is not installed in this app: add it with vp add @basis/parallax to use this.",
    );
  });

  test("finds entries by what they are for, best first", () => {
    const found = run("docs", "--search", "date range");
    expect(found.stdout.split("\n", 1)[0]).toMatch(/^ {2}DateRangePicker +component /u);
    const result = z.object({ name: z.string() });
    const json = z
      .object({ query: z.string(), results: z.array(result) })
      .parse(JSON.parse(run("docs", "--search", "date", "range", "--json").stdout));
    expect(json.query).toBe("date range");
    expect(json.results[0]?.name).toBe("DateRangePicker");
  });
});

describe("vp run docs, for an icon", { timeout: 30_000 }, () => {
  test("lists every icon by group, with its aliases, and prints one by its name or an alias", () => {
    const listed = run("docs", "icons").stdout;
    for (const name of catalogue.icons) {
      expect(listed, name).toMatch(new RegExp(String.raw`\b${name}\b`, "u"));
    }
    expect(listed).toContain("\nArrows and chevrons:\n");
    expect(listed).toContain("ArrowDownWideNarrowIcon (SortDescIcon)");
    expect(run("docs", "ArrowUpDownIcon").stdout.split("\n", 1)[0]).toBe(
      'ArrowUpDownIcon, an icon from @basis/ui: import { ArrowUpDownIcon } from "@basis/ui";',
    );
    expect(flat(run("docs", "SortDescIcon").stdout)).toContain(
      "SortDescIcon is lucide's older name for ArrowDownWideNarrowIcon, the same icon",
    );
    expect(run("docs", "icons", "--json").stdout).toContain('"kind": "icons"');
  });

  test("names the nearest icons for one @basis/ui lacks", () => {
    const missing = run("docs", "ArrowLeftRightIcon");
    expect(missing.status).toBe(1);
    expect(missing.stderr).toMatch(
      /^ERROR @basis\/ui has no icon named ArrowLeftRightIcon: the nearest are ArrowRightIcon, \w+, ArrowLeftIcon, .*; vp run docs icons lists all \d+ by group, and vp run docs NAME prints one\.\n$/u,
    );
  });

  test("finds icons by a word of their names, beside the other results", () => {
    const found = run("docs", "--search", "arrow").stdout;
    expect(flat(found)).toMatch(/Icons: [^.]*\bArrowUpDownIcon\b/u);
    expect(flat(run("docs", "--search", "sort").stdout)).toMatch(
      /Icons: [^.]*\bArrowDownWideNarrowIcon\b/u,
    );
  });
});

describe("vp run docs --search", { timeout: 30_000 }, () => {
  test.each([
    ["signed", /^ {2}(?:Num|Money|Bps|Pct|Price32|Formatted|CellBar) +component +signed: /u],
    [
      "gain loss",
      /^ {2}(?:Num|Money|Bps|Pct|Price32|Formatted) +component +signed: Colour a gain/u,
    ],
    ["percent input yield", /^ {2}AmountInput +component /u],
    ["route filters lazy", /^ {2}ui\/showing-and-taking-data\/filterbar +page +.*lazy chunk/u],
    ["fixture body match", /^ {2}ui\/running-the-app-in-fixture-mode +page /u],
    ["link", /^ {2}(?:ButtonLink|BreadcrumbLink|PaginationLink) +component /u],
  ])("--search %s finds what answers it first", (words, first) => {
    const found = run("docs", "--search", ...words.split(" "));
    expect(found.stdout.split("\n", 1)[0]).toMatch(first);
  });

  test("ranks a component whose prop the word names above a page that only mentions it", () => {
    const found = run("docs", "--search", "signed", "--json");
    const result = z.object({ kind: z.string(), name: z.string() });
    const { results } = z.object({ results: z.array(result) }).parse(JSON.parse(found.stdout));
    const num = results.findIndex((one) => one.name === "Num");
    const page = results.findIndex((one) => one.kind === "page");
    expect(num).toBeGreaterThanOrEqual(0);
    expect(page === -1 || num < page).toBe(true);
  });

  test("prints a subsection of the README by its heading", () => {
    const page = run("docs", "Writing a fixture");
    expect(page.stdout.startsWith("### Writing a fixture\n")).toBe(true);
    expect(run("docs", "writing-a-fixture").stdout).toBe(page.stdout);
  });
});

describe("vp run docs, for the app's API", { timeout: 30_000 }, () => {
  test("lists the operations of the app's openapi.json, and prints one with its schemas and the client's names", () => {
    expect(run("docs", "api").stdout).toMatch(
      /^The operations in openapi\.json:\n {2}list_trades +GET \/trades +Trades: Every trade the desks booked this week\.\n {2}book_trade +POST \/trades +Book a trade\n/u,
    );
    const operation = run("docs", "api/list_trades").stdout;
    expect(operation).toContain("list_trades: GET /trades, in openapi.json\n");
    expect(operation).toContain("  desk?: Desk, in the query\n    Only this desk's.\n");
    expect(operation).toContain(
      "  200 application/json: Trade[]\n    Trade: A trade the desk booked.\n",
    );
    expect(operation).toContain(
      '    face?: number, displayed as {"kind":"money"}\n        The face amount traded, in dollars.\n',
    );
    expect(operation).toContain('    Desk = "Rates" | "Credit"\n');
    expect(operation).toContain(
      "  503 application/json: Problem. service-unavailable: A service is unavailable\n",
    );
    expect(flat(operation)).toContain(
      "The client's hook is useListTrades from #api/client.ts, and listTrades sends the request outside React; its types and Zod schemas: Trade. Tests serve it with getListTradesMockHandler from #api/mocks.ts, or one status with getListTradesMockHandler200, getListTradesMockHandler503.",
    );
    expect(run("docs", "list_trades").stdout).toBe(operation);
  });

  test("prints an operation's body, and the schemas it names as JSON", () => {
    expect(run("docs", "api/book_trade").stdout).toContain("Body, application/json: Trade\n");
    const json = z
      .object({ id: z.string(), schemas: z.record(z.string(), z.unknown()) })
      .parse(JSON.parse(run("docs", "api/list_trades", "--json").stdout));
    expect(json.id).toBe("list_trades");
    expect(Object.keys(json.schemas)).toStrictEqual(["Trade", "Problem"]);
  });

  test("finds an operation by the words of its summary, and names the closest for one the document lacks", () => {
    expect(run("docs", "--search", "book", "trade").stdout).toMatch(
      /^ {2}book_trade +operation +Book a trade/mu,
    );
    expect(run("docs", "api/list_trade").stderr).toBe(
      "ERROR list_trade is not an operation in openapi.json: did you mean list_trades, book_trade? Run it again with one of them.\n",
    );
  });
});
