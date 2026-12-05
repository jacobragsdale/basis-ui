/* The page `vp run new form` writes: a form on TanStack Form for each field the operation's request body requires,
 * checked as it changes by the Zod schema orval generates, each field one of @basis/ui's form fields, an amount read
 * by AmountInput, a price in 32nds by Price32Input, a date by DatePicker, a time by TimeInput, a choice by NativeSelect,
 * a list of choices by MultiSelect, long text by Textarea and a flag by Checkbox, and sent with the generated mutation
 * through `submitTo`. A 422 lands on the fields its errors name, which the schema's shape names; any other
 * failure shows above the button; a success raises a toast. A field's description in the API's document is written for
 * the API's clients, in its terms, as a rate "as a fraction" under a field typed `4.25%`, so it is never the field's
 * help text: it stands in a comment above the field, for the page's author to say what a trader needs, if anything.
 * An edit form, of a PATCH or a PUT of one record, opens on the record (scaffold-form-edit.ts). */

import { commentText, jsxAttribute, jsxText, parameterArgument } from "./scaffold-code.ts";
import { access } from "./scaffold-fields.ts";
import {
  bodySchema,
  defaultLines,
  editFormName,
  editNote,
  editPage,
  recordImports,
  recordType,
  sentData,
} from "./scaffold-form-edit.ts";
import { emptiness, formFields, widgetOf } from "./scaffold-form-parts.ts";
import type { Field } from "./scaffold-fields.ts";
import { opening } from "./scaffold-plan.ts";
import type { Scaffold } from "./scaffold-plan.ts";
import { choiceReaders, importOf, paramsLine } from "./scaffold-view.ts";

/** The prop that says how a field may be empty, if it says one. */
function emptinessProps(field: Field): readonly string[] {
  const empty = emptiness(field);
  if (empty === "required" || (empty === "nullable" && widgetOf(field).reader !== undefined)) {
    return [];
  }
  return [empty];
}

/** The comment above a field that holds the API's description of it, which is written for the API's clients and so
 * is not the field's help text. */
function descriptionComment(field: Field): string {
  return field.description === undefined
    ? ""
    : `        {/* The API's description, for its clients rather than the user: ${commentText(field.description)} */}\n`;
}

function fieldElement(scaffold: Scaffold, field: Field): string {
  const id = `${scaffold.name}-${field.name.replaceAll(/[^\dA-Za-z]+/gu, "-")}`;
  const props = [
    jsxAttribute("id", id),
    jsxAttribute("label", field.label),
    ...emptinessProps(field),
    ...(field.kind === "choice" || field.kind === "choices"
      ? [
          `options={${JSON.stringify(field.options.map((option) => ({ label: option, value: option })))} as const}`,
        ]
      : []),
    // `format: time` is RFC 3339's time, which has its seconds, as `16:00:00`.
    ...(field.kind === "time" ? ["seconds"] : []),
    // A rate is typed with its unit, `4.25%` or `425bp`, and held as the fraction the API takes.
    ...(field.rate ? ["suffixes={rateSuffixes}"] : []),
  ];
  return `${descriptionComment(field)}        <form.Field name=${JSON.stringify(field.name)}>
          {(field) => <${widgetOf(field).component} ${props.join(" ")} field={field} />}
        </form.Field>`;
}

/** A field's line in the form's schema, where it differs from the body's: an amount or a price is what its input
 * holds, a number once its text reads as one, and a field the body may leave out holds `undefined` while empty. */
function schemaLine(model: string, field: Field): string | undefined {
  const shape = `${model}.shape${access(field.name)}`;
  const empty = emptiness(field);
  const held = empty === "optional" ? `${shape}.optional()` : shape;
  const { reader } = widgetOf(field);
  if (reader === undefined) {
    return empty === "optional" ? `  ${JSON.stringify(field.name)}: ${held},` : undefined;
  }
  const read = empty === "required" ? `${reader}()` : `${reader}().${empty}()`;
  return `  ${JSON.stringify(field.name)}: ${read}.pipe(${held}),`;
}

/** The form's schema: the body's, each amount or price read from what its input holds and checked by the body's own
 * rule, and each field the body may leave out empty as `undefined`. */
function schemaLines(scaffold: Scaffold, fields: readonly Field[]): string {
  const model = scaffold.model.name;
  const base = bodySchema(scaffold);
  const lines = fields.flatMap((field) => schemaLine(model, field) ?? []);
  const version = scaffold.resource?.version;
  const kept =
    version === undefined
      ? ""
      : `\n * The record's ${version.name} is no field: the form sends it back as it read it.`;
  if (lines.length === 0) {
    return `/** The body as the form holds it.${kept} */
const formSchema = ${base};`;
  }
  return `/** The body as the form holds it: each amount or price is what its input holds, a number once its text reads as
 * one, and a field the body may leave out is \`undefined\` while empty.${kept} */
const formSchema = ${base}.extend({
${lines.join("\n")}
});`;
}

/** Whether the form holds a field the body may leave out, which it drops before the body's schema reads it. */
function leavesOut(fields: readonly Field[]): boolean {
  return fields.some((field) => emptiness(field) === "optional");
}

const filledLines = `/** The form's value without the fields left empty, which the body leaves out rather than send as \`undefined\`. */
function filled(value: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([, held]) => held !== undefined));
}`;

/** What every form imports from @basis/ui, whatever its fields. */
const formParts = [
  "Button",
  "ErrorAlert",
  "FieldGroup",
  "Page",
  "errorsOnFields",
  "submitTo",
  "toast",
  "useTelemetry",
];

function formImports(scaffold: Scaffold, fields: readonly Field[]): string {
  const ui = [
    ...formParts,
    ...(scaffold.resource === undefined ? [] : ["QueryState"]),
    ...fields.flatMap((field) => [widgetOf(field).component, ...widgetOf(field).ui]),
  ];
  const record = recordImports(scaffold.resource);
  return [
    ...importOf(ui, "@basis/ui"),
    `import { useForm } from "@tanstack/react-form";`,
    ...importOf(scaffold.parameters.length > 0 ? ["useParams"] : [], "@tanstack/react-router"),
    `import type { ReactElement } from "react";`,
    `import type { z } from "zod";`,
    "",
    ...importOf([scaffold.model.name, scaffold.client.hook, ...record.values], "#api/client.ts"),
    ...importOf(record.types, "#api/client.ts", true),
  ].join("\n");
}

/** The body the mutation is sent, as its argument's line: what the form holds, without the fields left empty where
 * the body may leave them out. */
function sentLine(scaffold: Scaffold, data: string, leaves: boolean): string {
  if (leaves) {
    return `data: ${scaffold.model.name}.parse(filled(${data}))`;
  }
  return data === "data" ? "data" : `data: ${data}`;
}

/** The form component's hooks: the route's parameters, the mutation, and the form, which sends what its schema
 * reads, without the fields left empty where the body may leave them out. */
function formHooks(scaffold: Scaffold, fields: readonly Field[]): string {
  const data = sentData(scaffold.resource, "data");
  const sent = [
    ...scaffold.parameters.map((parameter) =>
      parameter.kind === "text"
        ? parameter.variable
        : `${parameter.variable}: ${parameterArgument(parameter)}`,
    ),
    sentLine(scaffold, data, leavesOut(fields)),
  ];
  const opened = scaffold.resource === undefined ? "" : `${defaultLines(scaffold, fields, "  ")}\n`;
  return `${paramsLine(scaffold)}  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: ${JSON.stringify(scaffold.name)} });
  };
  const sending = ${scaffold.client.hook}({
    mutation: {
      meta: { errorToast: false },
      onSuccess: () => {
        toast.add({ title: ${JSON.stringify(`${scaffold.title}: sent`)}, type: "success" });
      },
    },
  });
${opened}  const form = useForm({
    defaultValues: ${scaffold.resource === undefined ? "emptyForm" : "opened"},
    validators: {
      onChange: formSchema,
      onSubmitAsync: submitTo(formSchema, async (data) => sending.mutateAsync({ ${sent.join(", ")} })),
    },
  });`;
}

/** The form element: its fields, what went wrong, and the submit. */
function formElement(scaffold: Scaffold, fields: readonly Field[], button: string): string {
  return `      <form
        noValidate
        aria-label=${JSON.stringify(scaffold.title)}
        className="flex max-w-md flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit().catch(report);
        }}
      >
        <FieldGroup>
${fields.map((field) => fieldElement(scaffold, field)).join("\n")}
        </FieldGroup>
        <ErrorAlert error={errorsOnFields(sending.error, formSchema) === undefined ? sending.error : null} />
        <Button type="submit" disabled={sending.isPending} className="self-start">
          ${jsxText(button)}
        </Button>
      </form>`;
}

/** The form component: its fields, the mutation, and the submit; an edit form's, of the record its page loaded. */
function formComponent(scaffold: Scaffold, fields: readonly Field[], button: string): string {
  const { resource } = scaffold;
  const form = formElement(scaffold, fields, button);
  if (resource === undefined) {
    return `function ${scaffold.component}(): ReactElement {
${formHooks(scaffold, fields)}
  return (
    <Page title=${JSON.stringify(scaffold.title)}>
${form}
    </Page>
  );
}`;
  }
  return `/** The form, opened on the record the page loaded. */
function ${editFormName(scaffold)}({ value }: { readonly value: ${resource.model.name} }): ReactElement {
${formHooks(scaffold, fields)}
  return (
${form}
  );
}

${editPage(scaffold, resource, editFormName(scaffold))}`;
}

/** The submit button's text: the operation's summary, else the page's title, in sentence case unless it is in Title
 * Case, as `Record Settlement`, where only its first word keeps its capital; `Book FX trade` stays as written. */
function buttonText(scaffold: Scaffold): string {
  const summary = scaffold.operation.summary ?? scaffold.title;
  const words = summary.split(" ");
  const titled = words.length > 1 && words.every((word) => /^[A-Z][a-z]/u.test(word));
  const text = titled ? summary.toLowerCase() : summary;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** `vp run new form`: a form for the operation's request body, opened on the record for an edit. */
function formPage(scaffold: Scaffold): string {
  const fields = formFields(scaffold);
  const flags = scaffold.fields.fields
    .filter((field) => !fields.includes(field) && field.name !== scaffold.resource?.version?.name)
    .map(({ name }) => name);
  const left = [...flags, ...scaffold.fields.skipped];
  const leftNote =
    left.length === 0
      ? ""
      : ` It leaves out ${left.join(", ")}, a flag the body does not require or a field that holds an object or a list: add a field for each the page needs.`;
  const comment = opening(
    `${scaffold.title}: a form for operation ${scaffold.operation.id} (${scaffold.operation.method} ${scaffold.operation.template}), as vp run new form wrote it, a field for each value its body takes, checked by the schema orval generates.${editNote(scaffold)} A 422 lands on the fields its errors name; any other failure shows above the button. A field's description in the API's document is for its clients, so it stands in a comment above the field rather than as its help: give a field a description where the user needs one.${leftNote}`,
  );
  const helpers = [
    scaffold.resource === undefined ? defaultLines(scaffold, fields, "") : "",
    leavesOut(fields) ? filledLines : "",
    choiceReaders(scaffold).trim(),
  ].filter((block) => block !== "");
  const record = scaffold.resource === undefined ? "" : recordType(scaffold.resource);
  return `${comment}

${formImports(scaffold, fields)}
${record}
${schemaLines(scaffold, fields)}

${[...helpers, formComponent(scaffold, fields, buttonText(scaffold))].join("\n\n")}

export { ${scaffold.component} };
`;
}

export { buttonText, formPage };
