/* What `vp run new form` writes the same in every form: each field's component from @basis/ui, which binds it to
 * TanStack Form, by the kind of value it holds, the schema that reads what the component holds, and the value it
 * starts at while empty. */

import type { Field, FieldKind } from "./scaffold-fields.ts";
import type { Scaffold } from "./scaffold-plan.ts";

/** A form field from @basis/ui, what else the form needs from there, and, for a number, the schema that reads what
 * its input holds. */
interface Widget {
  readonly component: string;
  readonly ui: readonly string[];
  /** The schema of what the input holds, as `amountSchema`, for a field whose input holds text until it reads. */
  readonly reader?: string;
}

/** Each kind's form field. */
const widgets: Readonly<Record<FieldKind, Widget>> = {
  boolean: { component: "FormCheckboxField", ui: [] },
  choice: { component: "FormSelectField", ui: [] },
  choices: { component: "FormMultiSelectField", ui: [] },
  date: { component: "FormDateField", ui: [] },
  instant: { component: "FormTextField", ui: [] },
  number: { component: "FormAmountField", reader: "amountSchema", ui: ["amountSchema"] },
  text: { component: "FormTextField", ui: [] },
  time: { component: "FormTimeField", ui: [] },
};

/** A Treasury price in 32nds, which the API declares with `x-basis-format`'s `price32` or `format: price32`, or names
 * as one. */
const price32: Widget = {
  component: "FormPrice32Field",
  reader: "price32Schema",
  ui: ["price32Schema"],
};

/** A rate, typed in percent or basis points and held as a fraction, which `rateSuffixes` reads. */
const rate: Widget = {
  component: "FormAmountField",
  reader: "amountSchema",
  ui: ["amountSchema", "rateSuffixes"],
};

/** Text of several lines. */
const textarea: Widget = { component: "FormTextareaField", ui: [] };

/** A field's form field: its kind's, but a price in 32nds on FormPrice32Field, a rate on FormAmountField with
 * `rateSuffixes`, and long text on FormTextareaField. */
function widgetOf(field: Field): Widget {
  if (field.price32) {
    return price32;
  }
  if (field.rate) {
    return rate;
  }
  return field.long ? textarea : widgets[field.kind];
}

/** Each kind of field's starting value when the body requires it: empty text, no amount, unticked, the first choice,
 * or none of a list's. */
const emptyValues: Readonly<Record<FieldKind, (field: Field) => string>> = {
  boolean: () => "false",
  choice: (field) => JSON.stringify(field.options[0] ?? ""),
  choices: () => "[]",
  date: () => '""',
  instant: () => '""',
  number: () => "null",
  text: () => '""',
  time: () => '""',
};

/** How a field may be empty, as step 7.3's form fields say it: `nullable` holds `null` while empty, `optional` holds
 * `undefined`, so the body leaves the field out, and a required field holds its kind's empty value. An amount's or a
 * price's `null` is its input's own, so it says only `optional`. */
function emptiness(field: Field): "nullable" | "optional" | "required" {
  if (field.nullable) {
    return "nullable";
  }
  return field.required ? "required" : "optional";
}

/** A field's starting value, empty as its emptiness says. */
function emptyValue(field: Field): string {
  const empty = emptiness(field);
  if (empty === "required") {
    return emptyValues[field.kind](field);
  }
  return empty === "nullable" ? "null" : "undefined";
}

/** The fields a form has: each value the body takes, but a flag it does not require, since a checkbox holds no empty
 * state, and the version of the record an edit form opened on, which it holds out of sight. */
function formFields(scaffold: Pick<Scaffold, "fields" | "resource">): readonly Field[] {
  return scaffold.fields.fields.filter(
    (field) =>
      (field.kind !== "boolean" || emptiness(field) === "required") &&
      field.name !== scaffold.resource?.version?.name,
  );
}

export { emptiness, emptyValue, formFields, widgetOf };
export type { Widget };
