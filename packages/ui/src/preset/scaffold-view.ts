/* The pages `vp run new table` and `vp run new page` write: a DataTable with a column for each field of the response's
 * rows, or a card with each field of the response, each number shown by the display format the API declares. The
 * query's loading, error and retry are the DataTable's, or QueryState's. */

import { choiceReader, parameterArgument } from "./scaffold-code.ts";
import { access } from "./scaffold-fields.ts";
import type { Field } from "./scaffold-fields.ts";
import { opening, skippedNote } from "./scaffold-plan.ts";
import type { Scaffold } from "./scaffold-plan.ts";

/** An import line of `names` from `module`, or none when there are none. */
function importOf(names: readonly string[], module: string, typeOnly = false): string[] {
  const sorted = [...new Set(names)].toSorted();
  return sorted.length === 0
    ? []
    : [`import ${typeOnly ? "type " : ""}{ ${sorted.join(", ")} } from "${module}";`];
}

/** The imports from `@basis/ui`, the router, React and the client a page needs. */
function importLines(scaffold: Scaffold, ui: readonly string[], types: readonly string[]): string {
  const { derived, name } = scaffold.model;
  const formatted = scaffold.fields.fields.some(({ format }) => format !== undefined);
  const client = [
    scaffold.client.hook,
    ...(derived ? [scaffold.client.call] : []),
    ...(formatted ? ["displayFormats"] : []),
  ];
  return [
    ...importOf(ui, "@basis/ui"),
    ...importOf(types, "@basis/ui", true),
    ...importOf(scaffold.parameters.length > 0 ? ["useParams"] : [], "@tanstack/react-router"),
    `import type { ReactElement } from "react";`,
    "",
    ...importOf(client, "#api/client.ts"),
    ...importOf(derived ? [] : [name], "#api/client.ts", true),
  ].join("\n");
}

/** The type the page names its value by: the model, or one derived from the request function's answer. */
function typeLine(scaffold: Scaffold, row: boolean): string {
  if (!scaffold.model.derived) {
    return "";
  }
  const element = row ? "[number]" : "";
  return `\n/** What operation ${scaffold.operation.id} answers${row ? ", a row of it" : ""}. */\ntype ${scaffold.model.name} = Awaited<ReturnType<typeof ${scaffold.client.call}>>["data"]${element};\n`;
}

/** The line that reads the route's parameters, or none for a route with none. */
function paramsLine(scaffold: Scaffold): string {
  const names = scaffold.parameters.map(({ variable }) => variable);
  return names.length === 0
    ? ""
    : `  const { ${names.join(", ")} } = useParams({ from: ${JSON.stringify(scaffold.routePath)} });\n`;
}

/** The functions that read the route's choice parameters, as the API's choices. */
function choiceReaders(scaffold: Scaffold): string {
  return scaffold.parameters
    .filter(({ kind }) => kind === "choice")
    .map((parameter) => choiceReader(parameter))
    .join("");
}

/** The hook's call, with the route's parameters as the API declares them, and the line that reads them. */
function queryLines(scaffold: Scaffold, variable: string): string {
  const passed = scaffold.parameters.map((parameter) => parameterArgument(parameter));
  return `${paramsLine(scaffold)}  const ${variable} = ${scaffold.client.hook}(${passed.join(", ")});`;
}

/** A list of choices as text, each separated by a comma, or `null` for a list the API may leave out or send as null. */
function listText(field: Field, read: string): string {
  return field.required && !field.nullable ? `${read}.join(", ")` : `${read}?.join(", ") ?? null`;
}

/** The value a row's field gives its column: as the API sends it, a yes or no for a flag, a list as text. */
function columnValue(field: Field): string {
  const read = `row${access(field.name)}`;
  if (field.kind === "boolean") {
    return field.required && !field.nullable ? `(${read} ? "Yes" : "No")` : read;
  }
  if (field.kind === "choices") {
    return listText(field, read);
  }
  return field.required ? read : `${read} ?? null`;
}

/** A field whose name says it holds an identifier: an id, as `id`, `security_id` or `tradeId`, or a security's code. */
const identifierName = /(?:^|_)(?:id|cusip|isin|sedol|figi)$/iu;
/** A camel-case name ending in an id, `tradeId`, where `paid` is no id. */
const camelIdentifierName = /[a-z]Id$/u;

/** Whether a field holds a date or an instant, which DateTime shows. */
function timed({ kind }: Field): boolean {
  return kind === "date" || kind === "instant";
}

/** A table's column for a field: a text column whose field names an identifier sorts by code point, and a date or an
 * instant the row always holds shows through DateTime. */
function columnLine(field: Field): string {
  const numeric = field.kind === "number";
  const identifier =
    field.kind === "text" &&
    (identifierName.test(field.name) || camelIdentifierName.test(field.name));
  const shownTime = timed(field) && field.required && !field.nullable;
  const parts = [
    ...(shownTime ? [`cell: (row) => <DateTime value={row${access(field.name)}} />`] : []),
    ...(numeric && field.format !== undefined ? [`format: ${field.format}`] : []),
    `header: ${JSON.stringify(field.label)}`,
    `id: ${JSON.stringify(field.name)}`,
    ...(identifier ? ["identifier: true"] : []),
    `value: (row) => ${columnValue(field)}`,
    ...(numeric ? [`variant: "numeric"`] : []),
  ];
  return `  { ${parts.join(", ")} },`;
}

/** Whether a field's name says it holds an identifier. */
function namesAnIdentifier({ name }: Field): boolean {
  return identifierName.test(name) || camelIdentifierName.test(name);
}

/** The fields that together name a row: `id` where there is one, else every field whose name says it holds an
 * identifier, as a position's book and security; none when no field does, since a column of values, as a side or a
 * book, repeats from row to row. */
function keyFields(fields: readonly Field[]): readonly Field[] {
  const present = fields.filter(
    ({ kind, required, nullable }) =>
      required && !nullable && (kind === "text" || kind === "choice" || kind === "number"),
  );
  const id = present.find(({ name }) => name === "id");
  return id === undefined ? present.filter((field) => namesAnIdentifier(field)) : [id];
}

/** What names a row for `getRowId`: its key fields, joined where there are several, or the whole row where no field
 * names one. */
function rowId(fields: readonly Field[]): string {
  const reads = keyFields(fields).map((field) => {
    const read = `row${access(field.name)}`;
    return field.kind === "number" ? `String(${read})` : read;
  });
  const [only] = reads;
  if (only === undefined) {
    return "JSON.stringify(row)";
  }
  return reads.length === 1 ? only : `[${reads.join(", ")}].join(":")`;
}

/** What the table's comment says when no field names a row. */
function rowIdNote(fields: readonly Field[]): string {
  return keyFields(fields).length > 0
    ? ""
    : " No field names a row, so each row is named by its whole value: give getRowId the row's key once the API has one.";
}

/** `vp run new table`: a DataTable of the rows the operation answers. */
function tablePage(scaffold: Scaffold): string {
  const { fields } = scaffold.fields;
  const times = fields.some((field) => timed(field) && field.required && !field.nullable);
  const ui = ["DataTable", "Page", "useTelemetry", ...(times ? ["DateTime"] : [])];
  const comment = opening(
    `${scaffold.title}: a table of what operation ${scaffold.operation.id} answers (${scaffold.operation.method} ${scaffold.operation.template}), as vp run new table wrote it, a column for each field of a row, each number shown by the display format the API declares.${skippedNote(scaffold)}${rowIdNote(fields)}`,
  );
  return `${comment}

${importLines(scaffold, ui, ["DataTableColumn"])}
${typeLine(scaffold, true)}${choiceReaders(scaffold)}
const columns: readonly DataTableColumn<${scaffold.model.name}>[] = [
${fields.map((field) => columnLine(field)).join("\n")}
];

function ${scaffold.component}(): ReactElement {
${queryLines(scaffold, "rows")}
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: ${JSON.stringify(scaffold.name)} });
  };
  return (
    <Page title=${JSON.stringify(scaffold.title)}>
      <DataTable
        label=${JSON.stringify(scaffold.title)}
        columns={columns}
        data={rows.data?.data}
        getRowId={(row) => ${rowId(fields)}}
        loading={rows.isPending}
        error={rows.error}
        onRetry={() => {
          rows.refetch().catch(report);
        }}
      />
    </Page>
  );
}

export { ${scaffold.component} };
`;
}

interface Shown {
  readonly code: string;
  readonly ui: readonly string[];
}

/** A number by its display format, or by Num's defaults where the API declares none. */
function numberShown(field: Field, read: string): Shown {
  const shown = field.required ? read : `${read} ?? null`;
  return field.format === undefined
    ? { code: `<Num value={${shown}} />`, ui: ["Num"] }
    : { code: `<Formatted value={${shown}} format={${field.format}} />`, ui: ["Formatted"] };
}

/** What the detail shows of a field, as an expression: a number by its format, a date or an instant by DateTime,
 * which shows the formatter's text for a null, a flag as yes or no, a list as text. */
function detailValue(field: Field): Shown {
  const read = `value${access(field.name)}`;
  const present = field.required && !field.nullable;
  if (field.kind === "number") {
    return numberShown(field, read);
  }
  if (field.kind === "boolean") {
    return { code: present ? `${read} ? "Yes" : "No"` : `String(${read} ?? "")`, ui: [] };
  }
  if (field.kind === "choices") {
    return { code: listText(field, read), ui: [] };
  }
  return timed(field)
    ? { code: `<DateTime value={${read}} />`, ui: ["DateTime"] }
    : { code: read, ui: [] };
}

/** What every detail page imports from @basis/ui, whatever its fields. */
const detailParts = ["Card", "CardContent", "DescriptionList", "Page", "QueryState"];

/** `vp run new page`: a card of each field the operation answers, in a DescriptionList. */
function detailPage(scaffold: Scaffold): string {
  const { fields } = scaffold.fields;
  const shown = fields.map((field) => ({ field, shown: detailValue(field) }));
  const ui = [...detailParts, ...shown.flatMap((one) => one.shown.ui)];
  const rows = shown
    .map(
      ({ field, shown: { code } }) =>
        `            { description: ${code}, term: ${JSON.stringify(field.label)} },`,
    )
    .join("\n");
  const comment = opening(
    `${scaffold.title}: what operation ${scaffold.operation.id} answers (${scaffold.operation.method} ${scaffold.operation.template}), as vp run new page wrote it, each field in a card, each number shown by the display format the API declares.${skippedNote(scaffold)}`,
  );
  return `${comment}

${importLines(scaffold, ui, [])}
${typeLine(scaffold, false)}${choiceReaders(scaffold)}
function Details({ value }: { readonly value: ${scaffold.model.name} }): ReactElement {
  return (
    <Card>
      <CardContent>
        <DescriptionList
          columns={2}
          items={[
${rows}
          ]}
        />
      </CardContent>
    </Card>
  );
}

function ${scaffold.component}(): ReactElement {
${queryLines(scaffold, "detail")}
  return (
    <Page title=${JSON.stringify(scaffold.title)}>
      <QueryState query={detail}>{(response) => <Details value={response.data} />}</QueryState>
    </Page>
  );
}

export { ${scaffold.component} };
`;
}

export { choiceReaders, columnLine, detailPage, paramsLine, tablePage };
