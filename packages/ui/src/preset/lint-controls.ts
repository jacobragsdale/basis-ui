/* `basis/no-raw-control`: an app's `<select>`, `<input>` and `<textarea>` are @basis/ui's, which hold the theme's look,
 * its focus ring and its sizes. A hidden or a file input has no component, and passes. lint-plugin.ts registers it. */

import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

/** What replaces an input of each type; any other type is an Input. */
const inputs: Readonly<Record<string, string>> = {
  checkbox: "Checkbox, or Switch for a setting that takes effect at once",
  date: "DatePicker",
  number: "AmountInput",
  radio: "RadioGroup and RadioGroupItem",
  search: "SearchInput",
};
const withoutComponent = new Set(["file", "hidden"]);

/** An element's `type` where it is written as text. */
function typeOf(node: ESTree.JSXOpeningElement): string | undefined {
  for (const attribute of node.attributes) {
    if (
      attribute.type === "JSXAttribute" &&
      attribute.name.type === "JSXIdentifier" &&
      attribute.name.name === "type" &&
      attribute.value?.type === "Literal"
    ) {
      return attribute.value.value;
    }
  }
  return undefined;
}

/** The component to use in place of the element, or undefined for one that may stay. */
function replacement(node: ESTree.JSXOpeningElement): string | undefined {
  if (node.name.type !== "JSXIdentifier") {
    return undefined;
  }
  const { name } = node.name;
  if (name === "select") {
    return "NativeSelect with NativeSelectOption, or Combobox for a long list";
  }
  if (name === "textarea") {
    return "Textarea";
  }
  const type = name === "input" ? (typeOf(node) ?? "text") : undefined;
  return type === undefined || withoutComponent.has(type) ? undefined : (inputs[type] ?? "Input");
}

const noRawControl = defineRule({
  create(context) {
    return {
      JSXOpeningElement(node): void {
        const component = replacement(node);
        if (component !== undefined) {
          context.report({
            message: `ERROR a raw form control has none of the theme's look, focus ring or sizes: use ${component} from @basis/ui.`,
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: { description: "An app's form controls are @basis/ui's, not raw elements." },
    type: "problem",
  },
});

export { noRawControl };
