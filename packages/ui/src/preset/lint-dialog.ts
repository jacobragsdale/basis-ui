/* Lint rule `basis/no-vague-dialog-action`: rejects vague confirmation labels ("OK", "Yes", "Confirm", "Submit",
 * "Continue") on `<AlertDialogAction>` so confirmation dialogs always name the concrete action they perform. */

import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const vagueLabels = new Set(["ok", "yes", "confirm", "submit", "continue"]);

function staticTextOf(children: readonly ESTree.JSXChild[]): string | undefined {
  const parts: string[] = [];
  for (const child of children) {
    if (child.type === "JSXText") {
      parts.push(child.value);
    } else if (
      child.type === "JSXExpressionContainer" &&
      child.expression.type === "Literal" &&
      typeof child.expression.value === "string"
    ) {
      parts.push(child.expression.value);
    } else {
      return undefined;
    }
  }
  return parts.join("").trim();
}

const noVagueDialogAction = defineRule({
  create(context) {
    return {
      JSXElement(node): void {
        const { name } = node.openingElement;
        if (name.type !== "JSXIdentifier" || name.name !== "AlertDialogAction") {
          return;
        }
        const label = staticTextOf(node.children);
        if (label !== undefined && vagueLabels.has(label.toLowerCase())) {
          context.report({
            message: `ERROR AlertDialogAction label "${label}" is vague: name the concrete action instead, such as "Delete book", "Cancel trade" or "Book trade".`,
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "An AlertDialogAction names the concrete action it performs, never OK/Yes/Confirm.",
    },
    type: "problem",
  },
});

export { noVagueDialogAction };
