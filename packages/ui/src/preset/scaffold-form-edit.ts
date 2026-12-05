/* What `vp run new form` writes for an edit form, beside what every form has (scaffold-form.ts): the page reads the
 * record with its GET and shows the form once it has it, titled with the record's key; the form starts at the record's
 * values, holds the version the body names out of sight, and sends it back as it read it. */

import { access } from "./scaffold-fields.ts";
import type { Field } from "./scaffold-fields.ts";
import { emptyValue } from "./scaffold-form-parts.ts";
import { heldFor } from "./scaffold-edit.ts";
import { parameterArgument } from "./scaffold-code.ts";
import type { Resource, Scaffold } from "./scaffold-plan.ts";
import { titleLines, titleProps } from "./scaffold-names.ts";
import { paramsLine } from "./scaffold-view.ts";

/** A name as an object literal's key: bare where it is an identifier, quoted where it is not. */
function propertyKey(name: string): string {
  return /^[$A-Z_a-z][\w$]*$/u.test(name) ? name : JSON.stringify(name);
}

/** The record's field a form's field starts at, where the form opens on a record that holds it. */
function heldField(scaffold: Pick<Scaffold, "resource">, field: Field): Field | undefined {
  const { resource } = scaffold;
  return resource === undefined || resource.version?.name === field.name
    ? undefined
    : heldFor(field, resource.fields.fields);
}

/** A form field's starting value read from the record: as it holds it, or the field's empty value where the record may
 * hold none. */
function heldValue(held: Field, empty: string): string {
  const read = `value${access(held.name)}`;
  if (held.required && !held.nullable) {
    return read;
  }
  return empty === "undefined" && !held.nullable ? read : `${read} ?? ${empty}`;
}

/** What the mutation sends as its body: what the form holds, with the record's version, as it was read, where the body
 * names one. */
function sentData(resource: Resource | undefined, data: string): string {
  const version = resource?.version;
  return version === undefined
    ? data
    : `{ ...${data}, ${propertyKey(version.name)}: value${access(version.name)} }`;
}

/** The schema the form checks with: the body's, without the version, which the form holds out of sight. */
function bodySchema(scaffold: Pick<Scaffold, "model" | "resource">): string {
  const version = scaffold.resource?.version;
  const model = scaffold.model.name;
  return version === undefined ? model : `${model}.omit({ ${propertyKey(version.name)}: true })`;
}

/** The page of an edit form: the record read by its GET, the form shown once it has loaded, keyed by its version so a
 * newer one opens a new form, and the page titled with the record's key. */
function editPage(scaffold: Scaffold, resource: Resource, form: string): string {
  const passed = resource.parameters.map((parameter) => parameterArgument(parameter));
  const { version } = resource;
  const key = version === undefined ? "" : ` key={response.data${access(version.name)}}`;
  return `function ${scaffold.component}(): ReactElement {
${paramsLine(scaffold)}  const current = ${resource.client.hook}(${passed.join(", ")});
${titleLines(scaffold, "current")}
  return (
    <Page ${titleProps(scaffold)}>
      <QueryState query={current}>
        {(response) => <${form}${key} value={response.data} />}
      </QueryState>
    </Page>
  );
}`;
}

/** The type of the record the form opens on, where it is derived from the GET's call. */
function recordType(resource: Resource): string {
  return resource.model.derived
    ? `\n/** What operation ${resource.operation.id} answers, the record the form opens on. */\ntype ${resource.model.name} = Awaited<ReturnType<typeof ${resource.client.call}>>["data"];\n`
    : "";
}

/** What an edit form imports from the client beside the body's model and the mutation: the GET's hook, and the
 * record's type or the call it is derived from. */
function recordImports(resource: Resource | undefined): {
  readonly values: readonly string[];
  readonly types: readonly string[];
} {
  if (resource === undefined) {
    return { types: [], values: [] };
  }
  const { client, model } = resource;
  return model.derived
    ? { types: [], values: [client.hook, client.call] }
    : { types: [model.name], values: [client.hook] };
}

/** A field's starting value: the record's, where an edit form opens on one that holds it, else empty. */
function startingCode(scaffold: Scaffold, field: Field): string {
  const held = heldField(scaffold, field);
  return held === undefined ? emptyValue(field) : heldValue(held, emptyValue(field));
}

/** The form's starting values: an edit form's from the record, within its component; a new record's, empty. */
function defaultLines(scaffold: Scaffold, fields: readonly Field[], indent: string): string {
  const values = fields.map(
    (field) => `${indent}  ${JSON.stringify(field.name)}: ${startingCode(scaffold, field)},`,
  );
  const name = scaffold.resource === undefined ? "emptyForm" : "opened";
  const said =
    scaffold.resource === undefined
      ? ""
      : `${indent}// The form starts at the record as the API answered it.\n`;
  return `${said}${indent}const ${name}: z.input<typeof formSchema> = {
${values.join("\n")}
${indent}};`;
}

/** The name of an edit form's own component, which its page shows once the record has loaded. */
function editFormName(scaffold: Pick<Scaffold, "component">): string {
  return scaffold.component.replace(/Page$/u, "Form");
}

/** What the page's opening comment says of an edit form: the record it opens on, and its version. */
function editNote(scaffold: Scaffold): string {
  const { resource } = scaffold;
  if (resource === undefined) {
    return "";
  }
  const { operation, version } = resource;
  const kept =
    version === undefined
      ? ""
      : ` It holds the record's ${version.name} out of sight and sends it back as it read it, so the API refuses a change made on an older version.`;
  return ` It opens on the record operation ${operation.id} (GET ${operation.template}) answers, each field the record holds starting at its value.${kept}`;
}

export {
  bodySchema,
  defaultLines,
  editFormName,
  editNote,
  editPage,
  heldField,
  heldValue,
  propertyKey,
  recordImports,
  recordType,
  sentData,
};
