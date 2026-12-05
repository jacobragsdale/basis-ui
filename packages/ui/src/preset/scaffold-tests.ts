/* The test `vp run new` writes beside a page: written with @basis/ui/testing, so it runs in Chromium and in a Node DOM,
 * with the API answered by the generated client's handler with the body the fixture holds. A table's test finds the
 * table and a cell of the first row, a page's its heading and a value, each by text no other cell or line shows; a
 * form's is scaffold-form-test.ts'. */

import { literalOf } from "./scaffold-fields.ts";
import type { Field } from "./scaffold-fields.ts";
import { opening } from "./scaffold-plan.ts";
import type { Scaffold } from "./scaffold-plan.ts";
import { namingParameter } from "./scaffold-names.ts";

/** A JSON object's entries, or none for any other value. */
function entriesOf(value: unknown): readonly (readonly [string, unknown])[] {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.entries(value)
    : [];
}

/** The text a view shows of a field of a row: a text's or a choice's value as it is. */
function shownText(field: Field, row: unknown): string | undefined {
  const value: unknown = entriesOf(row).find(([name]) => name === field.name)?.[1];
  return (field.kind === "text" || field.kind === "choice") &&
    typeof value === "string" &&
    value !== ""
    ? value
    : undefined;
}

/** The page's heading as it shows `body`: a record's title with its key, as `Bond 91282CJL6`, or the page's own. */
function headingText(
  scaffold: Pick<Scaffold, "key" | "kind" | "parameters" | "title">,
  body: unknown,
): string {
  const parameter = scaffold.kind === "table" ? undefined : namingParameter(scaffold);
  if (parameter === undefined) {
    return scaffold.title;
  }
  const { key } = scaffold;
  const held = key === undefined ? undefined : new Map(entriesOf(body)).get(key.field.name);
  const named =
    typeof held === "string" || typeof held === "number" ? String(held) : parameter.value;
  return `${scaffold.title} ${named}`;
}

/** What the test finds of the first row: the first text the page shows of a required text or choice field that no
 * other cell or line shows, as a row's id where the desk repeats from row to row, so the query finds one element on
 * any fixture; else the first one shown at all, which the test then finds among several. */
function firstText(
  scaffold: Scaffold,
  body: unknown,
): { readonly text: string; readonly unique: boolean } | undefined {
  const rows: readonly unknown[] = Array.isArray(body) ? body : [body];
  const { fields } = scaffold.fields;
  const shown = [
    headingText(scaffold, body),
    ...(scaffold.kind === "page" ? fields.map(({ label }) => label) : []),
    ...rows.flatMap((row) => fields.flatMap((field) => shownText(field, row) ?? [])),
  ];
  const texts = fields
    .filter(({ required }) => required)
    .flatMap((field) => shownText(field, rows[0]) ?? []);
  const unique = texts.find((text) => shown.filter((other) => other === text).length === 1);
  if (unique !== undefined) {
    return { text: unique, unique: true };
  }
  const [first] = texts;
  return first === undefined ? undefined : { text: first, unique: false };
}

function responseBody(scaffold: Scaffold): unknown {
  return scaffold.fixture.response["body"];
}

function header(scaffold: Scaffold, kind: string): string {
  return opening(
    `The page vp run new ${kind} wrote for operation ${scaffold.operation.id}, answered by the generated client's handler with the body its fixture holds. Written with @basis/ui/testing, so it runs in Chromium and in a Node DOM.`,
  );
}

/** The line that finds the first row's text: the one element that shows it, or every one where several do. */
function findLine(
  table: boolean,
  { text, unique }: { readonly text: string; readonly unique: boolean },
): string {
  const quoted = JSON.stringify(text);
  if (table) {
    return unique
      ? `  expect(await screen.findByRole("cell", { name: ${quoted} })).toBeTruthy();`
      : `  expect(await screen.findAllByRole("cell", { name: ${quoted} })).not.toHaveLength(0);`;
  }
  return unique
    ? `  expect(await screen.findByText(${quoted})).toBeTruthy();`
    : `  expect(await screen.findAllByText(${quoted})).not.toHaveLength(0);`;
}

/** A table's or a page's test. */
function viewTest(scaffold: Scaffold): string {
  const body = responseBody(scaffold);
  const found = firstText(scaffold, body);
  const table = scaffold.kind === "table";
  const finds = [
    `  expect(await screen.findByRole("heading", { name: ${JSON.stringify(headingText(scaffold, body))} })).toBeTruthy();`,
  ];
  if (table) {
    finds.push(
      `  expect(await screen.findByRole("table", { name: ${JSON.stringify(scaffold.title)} })).toBeTruthy();`,
    );
  }
  if (found !== undefined) {
    finds.push(findLine(table, found));
  }
  return `${header(scaffold, scaffold.kind)}

import { mockApi, renderApp, screen } from "@basis/ui/testing";
import { afterAll, expect, test } from "vite-plus/test";

import { ${scaffold.client.handler} } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const api = await mockApi(${scaffold.client.handler}(${literalOf(body)}));

afterAll(async () => {
  await api.close();
});

test(${JSON.stringify(`the ${scaffold.title.toLowerCase()} page shows what the API answers`)}, async () => {
  renderApp(routeTree, ${JSON.stringify(scaffold.openPath)});
${finds.join("\n")}
});
`;
}

export { entriesOf, header, headingText, responseBody, viewTest };
