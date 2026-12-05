/* `vp run verify`'s lint stage ends a stock rule's line in the preset's own fix for the rules agents met most in round
 * 2's trials, where Oxlint's help said "Consider …" or named a web page (lint-fixes.ts). The probe runs `vp lint` in
 * packages/consumer, the app configured exactly as the README says, so each line holds the rule's real code and
 * message; the lint stage then reads that report, through an app whose `vp` prints it, as it reads an app's. */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, test, vi } from "vite-plus/test";

import { lintFindings } from "#preset/verify-tools.ts";

import { consumer, lintOutput } from "./lint-probe.ts";

// Each test here starts vp, which a busy CI runner can make take many seconds.
vi.setConfig({ testTimeout: 60_000 });

const folder = ".lint-probe-fixes";
const probeFolder = new URL(`${folder}/`, consumer);

const probe = `import { z } from "zod";

import { missing } from "./missing.ts";

declare function book(id: number): Promise<{ readonly data: string }>;
declare const pending: Promise<number>;
declare const label: string | undefined;
declare const count: number;
declare const rows: readonly number[];

const pageSearch = z.object({ page: z.int().min(1).optional().catch(undefined) });

async function bookAll(ids: readonly number[]): Promise<readonly string[]> {
  const booked: string[] = [];
  for (const id of ids) {
    if (id === 0) {
      continue;
    }
    const answer = await book(id);
    booked.push(answer.data);
  }
  return booked;
}

async function firstData(): Promise<string> {
  return (await book(1)).data;
}

function retry(): void {
  pending.catch((error: unknown) => {
    reportError(error);
  });
}

const broken: unknown = missing.call();
const parsed = JSON.parse("{}");
const listed: unknown = parsed.rows;
const shown = label ? "shown" : "hidden";
const largest = rows.reduce((held, row) => Math.max(held, row), 0);
const asserted = count as number;
const n = asserted;

function steps(): number {
  let total = 0;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  return total;
}

export { bookAll, broken, firstData, largest, listed, n, pageSearch, retry, shown, steps };
`;

/** A file of 301 lines, one over the limit. */
const long = `${Array.from({ length: 300 }, (_line, index) => `// Line ${String(index + 1)} of a long file.`).join("\n")}\nexport const last = "end";\n`;

const roots: string[] = [];

/** An app whose `vp` prints `report` for `vp lint` and nothing for `vp fmt`, as the probe's lint printed it. */
function appWithLint(report: string): string {
  const root = mkdtempSync(path.join(tmpdir(), "basis-ui-lint-fixes-"));
  roots.push(root);
  const vitePlus = path.join(root, "node_modules/vite-plus");
  mkdirSync(path.join(vitePlus, "bin"), { recursive: true });
  writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "app" }));
  writeFileSync(
    path.join(vitePlus, "package.json"),
    JSON.stringify({ name: "vite-plus", version: "0.0.0" }),
  );
  writeFileSync(
    path.join(vitePlus, "bin/vp"),
    `if (process.argv[2] === "lint") {\n  process.stdout.write(${JSON.stringify(report)});\n  process.exitCode = 1;\n}\n`,
  );
  return root;
}

rmSync(probeFolder, { force: true, recursive: true });
mkdirSync(probeFolder, { recursive: true });
writeFileSync(new URL("probe.ts", probeFolder), probe);
writeFileSync(new URL("plain.tsx", probeFolder), 'export const value = "no JSX";\n');
writeFileSync(new URL("long.ts", probeFolder), long);
const report = lintOutput(
  ...["probe.ts", "plain.tsx", "long.ts"].map((name) => `${folder}/${name}`),
);
const lines = lintFindings(appWithLint(report)).map(({ text }) => text);

afterAll(() => {
  rmSync(probeFolder, { force: true, recursive: true });
  for (const root of roots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

/** The place of the probe's line holding `text`, as `.lint-probe-fixes/probe.ts:12`. */
function at(text: string): string {
  return `${folder}/probe.ts:${String(probe.split("\n").findIndex((line) => line.includes(text)) + 1)}`;
}

/** The lines the preset gives its own fix, in the order the lint reports them. */
const expected = [
  `ERROR ${folder}/plain.tsx:1: Only files containing JSX may use the extension '.tsx' (react(jsx-filename-extension)): rename the file to .ts, since it holds no JSX, and change the imports that name it; a *.browser.test.tsx may keep its name.`,
  `ERROR ${folder}/long.ts:301: File has too many lines (301) (eslint(max-lines)): move a part the file holds into a file of its own beside it, as a dialog, a form or a table's columns, and import it.`,
  `ERROR ${at("function steps")}: function \`steps\` has too many statements (12). Maximum allowed is 10 (eslint(max-statements)): move steps into named functions beside it, as building a request's body in one and showing the outcome in another; a test (*.test.ts) has no such limit.`,
  `ERROR ${at("catch(undefined)")}: Do not use useless \`undefined\` (unicorn(no-useless-undefined)): leave the undefined out: useState<Trade>() starts a state empty, return; returns nothing, and an argument a function may go without is left off; a Zod schema's .catch(undefined) is safeParse(value).data, which is undefined when the value does not parse.`,
  `ERROR ${at("catch(undefined)")}: Prefer top-level await over using a promise chain (unicorn(prefer-top-level-await)): for a Zod schema's .catch at a module's top level, which the rule takes for a promise's, read the value with safeParse instead, as validateSearch: (search) => ({ page: pageNumber.safeParse(search["page"]).data }); for a promise, await it.`,
  `ERROR ${at("continue;")}: Unexpected use of \`continue\` statement (eslint(no-continue)): filter the items first, as rows.filter(isValid), or put the rest of the loop's body in an if block.`,
  `ERROR ${at("await book(id)")}: Unexpected \`await\` inside a loop (eslint(no-await-in-loop)): run them through eachLimited from @basis/ui/utils, as await eachLimited(rows, 1, book), which sends one at a time and gives each row's result or error, never all at once with Promise.all for rows a user gives, which sends every request together; await Promise.all(items.map(call)) only for a few calls that may run together.`,
  `ERROR ${at("(await book(1)).data")}: Do not access a member directly from an await expression (unicorn(no-await-expression-member)): await into a const first, then read it, as const row = await screen.findByRole(...) and then row.textContent, or const answer = await book(trade) and then answer.data.`,
  `ERROR ${at("pending.catch")}: Prefer \`async\`/\`await\` to the callback pattern (promise(prefer-await-to-callbacks)): await the promise in an async function, or pass .catch a function by name, as refetch().catch(reportError), since an event handler starts async work only that way.`,
  `ERROR ${at("rows.reduce")}: Don't use \`Array#reduce()\` and \`Array#reduceRight()\`, use \`for\` loops instead (unicorn(no-array-reduce)): add up a total with sumPrecise from @basis/ui/numbers, group with Object.groupBy, or build the result in a for...of loop.`,
  `ERROR ${at("const n = ")}: Identifier name is too short (< 2) (eslint(id-length)): name it for what it holds, as row, trade or index; only _, a, b, c, e, h, i, k, l, v, x and y may be one letter, and an API's property keeps the name the API gives it.`,
  `ERROR ${at("missing.call()")}: Unsafe call of a(n) \`error\` type typed value (typescript(no-unsafe-call)): its type is \`error\`, which a type error left: fix the TS error the types stage reports in this file first, such as a name an import no longer finds, and this line goes with it.`,
  `ERROR ${at("missing.call()")}: Unsafe member access .call on an \`error\` typed value (typescript(no-unsafe-member-access)): its type is \`error\`, which a type error left: fix the TS error the types stage reports in this file first, such as a name an import no longer finds, and this line goes with it.`,
  `ERROR ${at("JSON.parse")}: Unsafe assignment of an any value (typescript(no-unsafe-assignment)): give the value a type: annotate the helper's parameter or variable that holds it with the type its source declares, as HTMLElement for an element a query found or the client's type for an answer, and parse data of unknown shape with a zod schema; never cast.`,
  `ERROR ${at("parsed.rows")}: Unsafe member access .rows on an \`any\` value (typescript(no-unsafe-member-access)): give the value a type: annotate the helper's parameter or variable that holds it with the type its source declares, as HTMLElement for an element a query found or the client's type for an answer, and parse data of unknown shape with a zod schema; never cast.`,
  `ERROR ${at("label ?")}: Unexpected nullable string value in conditional (typescript(strict-boolean-expressions)): compare the value with what it must not be, as value !== undefined, text !== "" or count > 0; a value typed any needs its type first.`,
  `ERROR ${at("count as number")}: This assertion is unnecessary since it does not change the type of the expression (typescript(no-unnecessary-type-assertion)): remove the \`as\` or \`!\`: the value already has the type it asserts.`,
];

describe("verify's lint stage, on the stock rules agents meet most", () => {
  test("ends each line in the preset's own fix", () => {
    const own = lines.filter((line) => !line.includes(" (import("));
    expect(own.toSorted()).toStrictEqual(expected.toSorted());
  });

  test("names no web page and suggests nothing as Consider", () => {
    expect(lines.filter((line) => /https?:|Consider /u.test(line))).toStrictEqual([]);
  });
});
