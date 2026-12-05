/* The code a scaffold writes to name a record: the function a table gives `getRowId`, its doc comment saying which
 * property and why, and the title, with its breadcrumb, of a page of one record or an edit form, which carries the
 * record's key (scaffold-keys.ts) once its query has it. */

import { access } from "./scaffold-fields.ts";
import { identifierFields, sameName, textOf } from "./scaffold-keys.ts";
import type { PathParameter, Scaffold } from "./scaffold-plan.ts";

/** What names a row, and why, as the doc comment of the function `getRowId` takes says: the rows' primary key, else
 * every field whose name says it holds an identifier, together, else the whole row. */
function rowKeyOf(scaffold: Scaffold): { readonly code: string; readonly why: string } {
  const { key } = scaffold;
  if (key !== undefined) {
    return {
      code: textOf(key.field, `row${access(key.field.name)}`),
      why: `its ${key.field.name}, since ${key.why}`,
    };
  }
  const fields = identifierFields(scaffold.fields.fields);
  if (fields.length === 0) {
    return {
      code: "JSON.stringify(row)",
      why: "its whole value, since no field names a row; replace it with the row's key once the API has one",
    };
  }
  const reads = fields.map((field) => textOf(field, `row${access(field.name)}`));
  const names = fields.map(({ name }) => name);
  return {
    code: `[${reads.join(", ")}].join(":")`,
    why: `its ${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""} together, since no one field names a row and each is an identifier the schema requires`,
  };
}

/** The function that names a row for `getRowId`, its doc comment saying which property and why. */
function rowKeyLines(scaffold: Scaffold): string {
  const { code, why } = rowKeyOf(scaffold);
  return `/** A row's key: ${why}. */
function rowKey(row: ${scaffold.model.name}): string {
  return ${code};
}`;
}

/** What the table's comment says when no field names a row. */
function rowIdNote(scaffold: Scaffold): string {
  return scaffold.key !== undefined || identifierFields(scaffold.fields.fields).length > 0
    ? ""
    : " No field names a row, so each row is named by its whole value: give getRowId the row's key once the API has one.";
}

/** The parameter whose value names the record until its query has it: the one its key is named for, else the route's
 * only one. */
function namingParameter(
  scaffold: Pick<Scaffold, "key" | "parameters">,
): PathParameter | undefined {
  const { key, parameters } = scaffold;
  const named = parameters.find(
    (parameter) => key !== undefined && sameName(parameter.name, key.field.name),
  );
  return named ?? (parameters.length === 1 ? parameters[0] : undefined);
}

/** The line that writes the page's title, with the record's key once `query` has it and the route's parameter until
 * then, as `Bond 91282CJL6`; none for a page whose route has no parameter, which keeps its plain title. */
function titleLines(
  scaffold: Pick<Scaffold, "key" | "parameters" | "title">,
  query: string,
): string {
  const parameter = namingParameter(scaffold);
  if (parameter === undefined) {
    return "";
  }
  const { key } = scaffold;
  const words = scaffold.title;
  if (key === undefined) {
    return `  // The title and the breadcrumb name the record by the route's ${parameter.name}.
  const title = \`${words} \${${parameter.variable}}\`;`;
  }
  const read = `${query}.data${key.field.kind === "number" ? "" : "?"}.data${access(key.field.name)}`;
  const named =
    key.field.kind === "number"
      ? `${query}.data === undefined ? ${parameter.variable} : String(${read})`
      : `${read} ?? ${parameter.variable}`;
  return `  // The title and the breadcrumb name the record by its ${key.field.name}, since ${key.why}: the route's ${parameter.name} until it loads.
  const title = \`${words} \${${named}}\`;`;
}

/** The page's title and breadcrumb: the record's, where `titleLines` names it, else the page's own. */
function titleProps(scaffold: Pick<Scaffold, "key" | "parameters" | "title">): string {
  return namingParameter(scaffold) === undefined
    ? `title=${JSON.stringify(scaffold.title)}`
    : "title={title} breadcrumb={title}";
}

export { namingParameter, rowIdNote, rowKeyLines, titleLines, titleProps };
