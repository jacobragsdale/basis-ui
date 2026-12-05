/* What `vp run new form` writes the same in every form: each field's component from @basis/ui, which binds it to
 * TanStack Form, by the kind of value it holds, and the schema that reads what the component holds. */

import type { Field, FieldKind } from "./scaffold-fields.ts";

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

/** A Treasury price in 32nds, which the API declares with `x-basis-format`'s `price32`. */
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
  if (field.kind === "number" && field.formatKind === "price32") {
    return price32;
  }
  if (field.rate) {
    return rate;
  }
  return field.long ? textarea : widgets[field.kind];
}

export { widgetOf };
export type { Widget };
