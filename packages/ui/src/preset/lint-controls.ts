/* `basis/no-raw-control`: an app's `<button>`, `<a>`, `<select>`, `<input>` and `<textarea>` are @basis/ui's, which
 * hold the theme's look, its focus ring and its sizes. A hidden or a file input has no component, and an `<a>` passed
 * straight to a component's `render` or `link` prop takes that component's look, so both pass. lint-plugin.ts
 * registers it. */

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
const elementRenderProps = new Set(["link", "render"]);

/** Whether `node` is an element passed straight to a component's `render` or `link` prop, which styles it itself. */
function insideRenderProp(node: ESTree.JSXOpeningElement): boolean {
  const element = node.parent;
  const container = element?.type === "JSXElement" ? element.parent : null;
  const attribute = container?.type === "JSXExpressionContainer" ? container.parent : null;
  return (
    attribute?.type === "JSXAttribute" &&
    attribute.name.type === "JSXIdentifier" &&
    elementRenderProps.has(attribute.name.name)
  );
}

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
  if (name === "button") {
    return "Button";
  }
  if (name === "a") {
    return insideRenderProp(node) ? undefined : "TextLink or ButtonLink";
  }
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
            message: `ERROR a raw control has none of the theme's look, focus ring or sizes: use ${component} from @basis/ui.`,
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: { description: "An app's controls are @basis/ui's, not raw elements." },
    type: "problem",
  },
});

export { noRawControl };
