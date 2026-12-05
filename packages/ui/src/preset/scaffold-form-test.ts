/* The test `vp run new form` writes beside a form: it fills each field from the fixture's request, submits, and checks
 * what was sent and the success's toast; where the operation declares a 422, a second test answers with the problem
 * and finds it on the page. Each field is found within the form, and a rate is typed as a percentage. An edit form's
 * test opens on the record its fixture holds, fills only the fields the record does not, and saves: what it sends is
 * the record's values and its version, as the form read them. */

import { literalOf } from "./scaffold-fields.ts";
import { heldField } from "./scaffold-form-edit.ts";
import { emptiness, formFields } from "./scaffold-form-parts.ts";
import { buttonText } from "./scaffold-form.ts";
import type { Field } from "./scaffold-fields.ts";
import type { Scaffold } from "./scaffold-plan.ts";
import { entriesOf, header, responseBody } from "./scaffold-tests.ts";

/** What the form sends for a field the test leaves as it starts: a required flag unticked, a required choice's first
 * option, a required list of choices empty, `null` for a field that may be null, and nothing for one the body may
 * leave out. */
function startingValue(field: Field): readonly (readonly [string, unknown])[] {
  const empty = emptiness(field);
  if (empty === "optional") {
    return [];
  }
  if (empty === "nullable") {
    return [[field.name, null]];
  }
  if (field.kind === "choices") {
    return [[field.name, []]];
  }
  return [[field.name, field.kind === "boolean" ? false : (field.options[0] ?? null)]];
}

/** Whether the test fills a field with `value`: it is given, for a flag, ticked, and for a list, not empty. */
function fills(field: Field, value: unknown): boolean {
  if (field.kind === "choices") {
    return Array.isArray(value) && value.length > 0;
  }
  return value !== undefined && value !== null && (field.kind !== "boolean" || value === true);
}

/** The steps that choose a list's values: open its list, click each, and close it. */
function chooseSteps(label: string, value: unknown): readonly string[] {
  const chosen = Array.isArray(value) ? value.map(String) : [];
  return [
    `    async () => user.click(form.getByRole("combobox", { name: ${label} })),`,
    ...chosen.map(
      (option) =>
        `    async () => user.click(await screen.findByRole("option", { name: ${JSON.stringify(option)} })),`,
    ),
    `    async () => user.keyboard("{Escape}"),`,
  ];
}

/** What the form sends once the test has filled each field the fixture's request gives a value, and an edit form's
 * fields and version from the record it opened on. */
function sentBody(
  scaffold: Scaffold,
  fields: readonly Field[],
  values: ReadonlyMap<string, unknown>,
): unknown {
  const record = new Map(entriesOf(scaffold.resource?.fixture.response["body"]));
  const version = scaffold.resource?.version;
  const sentVersion: readonly (readonly [string, unknown])[] =
    version === undefined ? [] : [[version.name, record.get(version.name)]];
  return Object.fromEntries([
    ...sentVersion,
    ...fields.flatMap((field): readonly (readonly [string, unknown])[] => {
      const held = heldField(scaffold, field);
      const value = held === undefined ? values.get(field.name) : record.get(held.name);
      if (value === undefined || value === null) {
        return startingValue(field);
      }
      // A list of choices holds them in its options' order, whatever order they were chosen in.
      return field.kind === "choices" && Array.isArray(value) && held === undefined
        ? [[field.name, field.options.filter((option) => value.includes(option))]]
        : [[field.name, value]];
    }),
  ]);
}

/** A fraction as a percentage typed with its unit, its digits moved rather than multiplied, so that what the input
 * reads back is the very number: `4.25%` for 0.0425. */
function percentText(value: number): string {
  const parts = /^(?<sign>-?)(?<whole>\d+)(?:\.(?<fraction>\d+))?$/u.exec(String(value))?.groups;
  if (parts === undefined) {
    return `${String(value * 100)}%`;
  }
  const { sign = "", whole = "", fraction = "" } = parts;
  const digits = `${whole}${fraction.padEnd(2, "0")}`;
  const point = whole.length + 2;
  const moved = `${digits.slice(0, point)}.${digits.slice(point)}`
    .replace(/^0+(?=\d)/u, "")
    .replace(/\.?0*$/u, "");
  return `${sign}${moved}%`;
}

/** What the test types for a field's value: a rate as a percentage, anything else as its text. */
function typedText(field: Field, value: unknown): string {
  return field.rate && typeof value === "number" ? percentText(value) : String(value);
}

/** The steps that fill a field with the value the fixture's request gives it, each a function `inTurn` takes, each
 * field found within the form, whose own name may be a field's label, as a page `settle` with a field `settle`. */
function fillSteps(field: Field, value: unknown): readonly string[] {
  const label = JSON.stringify(field.label);
  if (field.kind === "boolean") {
    return [`    async () => user.click(form.getByRole("checkbox", { name: ${label} })),`];
  }
  if (field.kind === "choice") {
    return [
      `    async () => user.selectOptions(form.getByLabelText(${label}), ${JSON.stringify(value)}),`,
    ];
  }
  if (field.kind === "choices") {
    return chooseSteps(label, value);
  }
  const typed = `user.type(form.getByLabelText(${label}), ${JSON.stringify(typedText(field, value))})`;
  // A date and a time are taken as the field is left.
  return [
    field.kind === "date" || field.kind === "time"
      ? `    async () => {\n      await ${typed};\n      await user.tab();\n    },`
      : `    async () => ${typed},`,
  ];
}

/* Each step taken once the one before has finished, so that a form of many fields stays one test of few statements. */
const inTurnLines = `/** Takes each step once the one before has finished. */
async function inTurn(steps: readonly (() => Promise<unknown>)[]): Promise<void> {
  const [step, ...rest] = steps;
  if (step !== undefined) {
    await step();
    await inTurn(rest);
  }
}`;

/** The text a refusal shows wherever it lands: its first error's detail, on the field it names or above the button,
 * else its title. */
function refusalText(problem: unknown): string | undefined {
  const entries = new Map(entriesOf(problem));
  const errors = entries.get("errors");
  const list: readonly unknown[] = Array.isArray(errors) ? errors : [];
  const [first] = list;
  const detail = new Map(entriesOf(first)).get("detail");
  const title = entries.get("title");
  if (typeof detail === "string" && detail !== "") {
    return detail;
  }
  return typeof title === "string" && title !== "" ? title : undefined;
}

/** The test that answers the form with the API's 422, where the operation declares one, and finds it on the page. */
function refusalTest(scaffold: Scaffold): string {
  const { refusal } = scaffold;
  const problem: unknown = refusal?.fixture.response["body"];
  const text = refusalText(problem);
  if (refusal === undefined || text === undefined) {
    return "";
  }
  return `
test(${JSON.stringify(`the ${scaffold.title.toLowerCase()} form shows the API's refusal`)}, async () => {
  api.use(${refusal.handler}(${literalOf(problem)}));
  await send();
  expect(await screen.findAllByText(${JSON.stringify(text)}, { exact: false })).not.toHaveLength(0);
  expect(screen.queryByText(${JSON.stringify(`${scaffold.title}: sent`)})).toBeNull();
});
`;
}

/** The handlers the test answers the API with: the record's GET, for an edit form, then the change, which keeps what
 * it is sent. */
function mockLines(scaffold: Scaffold): string {
  const handlers = [
    ...(scaffold.resource === undefined ? [] : [scaffold.resource.client.handler]),
    scaffold.client.handler,
    ...(scaffold.refusal === undefined ? [] : [scaffold.refusal.handler]),
  ].toSorted();
  const { resource } = scaffold;
  const record =
    resource === undefined
      ? ""
      : `\n  ${resource.client.handler}(${literalOf(resource.fixture.response["body"])}),`;
  return `import { ${handlers.join(", ")} } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const sent: unknown[] = [];

const api = await mockApi(${record}
  ${scaffold.client.handler}(async ({ request }) => {
    sent.push(await request.json());
    return ${literalOf(responseBody(scaffold))};
  }),
);`;
}

/** A form's test: one that sends what the fixture's request holds and is answered with its success, and one answered
 * with the API's refusal. An edit form's opens on the record and sends it. */
function formTest(scaffold: Scaffold): string {
  const given = scaffold.fixture.request.body;
  const values =
    typeof given === "object" && given !== null
      ? new Map(Object.entries(given))
      : new Map<string, unknown>();
  const fields = formFields(scaffold);
  const steps = fields
    .filter(
      (field) => heldField(scaffold, field) === undefined && fills(field, values.get(field.name)),
    )
    .flatMap((field) => fillSteps(field, values.get(field.name)));
  const opens = scaffold.resource === undefined ? "Opens the form" : "Opens the form on the record";
  const what =
    scaffold.resource === undefined ? "sends what it is given" : "opens on the record and sends it";
  return `${header(scaffold, "form")}

import { mockApi, renderApp, screen, userEvent, within } from "@basis/ui/testing";
import { afterAll, expect, test } from "vite-plus/test";

${mockLines(scaffold)}

afterAll(async () => {
  await api.close();
});
${steps.length === 0 ? "" : `\n${inTurnLines}\n`}
/** ${opens}, fills each field the fixture's request gives a value, and sends it. */
async function send(): Promise<void> {
  renderApp(routeTree, ${JSON.stringify(scaffold.openPath)});
  const user = userEvent.setup();
  const form = within(await screen.findByRole("form", { name: ${JSON.stringify(scaffold.title)} }));
${steps.length === 0 ? "" : `  await inTurn([\n${steps.join("\n")}\n  ]);\n`}  await user.click(form.getByRole("button", { name: ${JSON.stringify(buttonText(scaffold))} }));
}

test(${JSON.stringify(`the ${scaffold.title.toLowerCase()} form ${what}`)}, async () => {
  await send();
  expect(await screen.findByText(${JSON.stringify(`${scaffold.title}: sent`)})).toBeTruthy();
  expect(sent).toStrictEqual([${literalOf(sentBody(scaffold, fields, values))}]);
});
${refusalTest(scaffold)}`;
}

export { formTest, percentText };
