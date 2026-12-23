/* `basis/no-obsolete-react` and `basis/no-context-provider`: React's APIs that React 19 and the React Compiler made
 * obsolete, which an agent trained on older React writes and which passed every other check. The first refuses
 * forwardRef, memo, useMemo, useCallback and useContext imported from react, re-exported from it, or read off React
 * as `React.memo`, and React imported whole, so that neither form gets past it; the second refuses `<Ctx.Provider>`,
 * but a Base UI part's. Each message is one line that starts with `ERROR` and ends with its fix (lint-bans.ts).
 * lint-plugin.ts registers them, and lint.ts and lint-limits.ts enforce both across library and app code. */

import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree, SourceCode } from "vite-plus/lint/plugins";

import { contextProvider, obsoleteReact, providerComponents, wholeReact } from "./lint-bans.ts";
import { unwrapped, variableAt } from "./lint-class-values.ts";

const react = "react";

/** The name an import or export specifier names, as `memo` of `memo as remembered` or of `"memo" as remembered`. */
function nameOf(node: ESTree.Node): string {
  if (node.type === "Identifier") {
    return node.name;
  }
  return node.type === "Literal" && typeof node.value === "string" ? node.value : "";
}

/** The message for react's export `name`: React whole for its default, the export's own if it is obsolete. */
function exportMessage(name: string): string | undefined {
  if (name === "default") {
    return wholeReact;
  }
  return Object.hasOwn(obsoleteReact, name) ? obsoleteReact[name] : undefined;
}

/** The module a name at `node` is imported from, or undefined if the file declares it otherwise or not at all. */
function importedFrom(sourceCode: SourceCode, node: ESTree.Node, name: string): string | undefined {
  const [definition] = variableAt(sourceCode, node, name)?.defs ?? [];
  const declaration = definition?.type === "ImportBinding" ? definition.parent : null;
  return declaration?.type === "ImportDeclaration" ? declaration.source.value : undefined;
}

/** Whether `node` is React whole: a name imported from react, as `React` of `import * as React`, or React's global,
 * which @types/react declares for a file that imports nothing. */
function isReact(sourceCode: SourceCode, node: ESTree.Node): boolean {
  const at = unwrapped(node);
  if (at.type !== "Identifier") {
    return false;
  }
  const declared = variableAt(sourceCode, at, at.name) !== undefined;
  return declared ? importedFrom(sourceCode, at, at.name) === react : at.name === "React";
}

/** forwardRef, memo, useMemo, useCallback and useContext, however a file reaches them, and React imported whole. */
const noObsoleteReact = defineRule({
  create(context) {
    const { sourceCode } = context;
    return {
      ExportAllDeclaration(node): void {
        if (node.source.value === react) {
          context.report({ message: wholeReact, node });
        }
      },
      ExportNamedDeclaration(node): void {
        if (node.source?.value !== react) {
          return;
        }
        for (const specifier of node.specifiers) {
          const message = exportMessage(nameOf(specifier.local));
          if (message !== undefined) {
            context.report({ message, node: specifier });
          }
        }
      },
      ImportDeclaration(node): void {
        if (node.source.value !== react) {
          return;
        }
        for (const specifier of node.specifiers) {
          const message =
            specifier.type === "ImportSpecifier"
              ? exportMessage(nameOf(specifier.imported))
              : wholeReact;
          if (message !== undefined) {
            context.report({ message, node: specifier });
          }
        }
      },
      ImportExpression(node): void {
        if (node.source.type === "Literal" && node.source.value === react) {
          context.report({ message: wholeReact, node });
        }
      },
      MemberExpression(node): void {
        const { property } = node;
        // `React.memo` and `React["memo"]`, but not `React[name]`, whose name is a variable's.
        const name = node.computed && property.type === "Identifier" ? "" : nameOf(property);
        const message = Object.hasOwn(obsoleteReact, name) ? obsoleteReact[name] : undefined;
        if (message !== undefined && isReact(sourceCode, node.object)) {
          context.report({ message, node });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "An app writes React 19's forms, not the APIs React 19 and the React Compiler made obsolete.",
    },
    type: "problem",
  },
});

/** The name a JSX tag starts with, as `Theme` of `<Theme.Context.Provider>`. */
function rootOf(node: ESTree.JSXMemberExpression): ESTree.JSXIdentifier | undefined {
  let at: ESTree.JSXMemberExpression["object"] = node.object;
  while (at.type === "JSXMemberExpression") {
    at = at.object;
  }
  return at.type === "JSXIdentifier" ? at : undefined;
}

/** `<Ctx.Provider>`, whose context React 19 renders as its own provider, but where the tag's name is imported from a
 * library whose `.Provider` is a component, as Base UI's `<Tooltip.Provider>`. */
const noContextProvider = defineRule({
  create(context) {
    const { sourceCode } = context;
    return {
      JSXOpeningElement(node): void {
        const { name } = node;
        if (name.type !== "JSXMemberExpression" || name.property.name !== "Provider") {
          return;
        }
        const root = rootOf(name);
        const library = root === undefined ? undefined : importedFrom(sourceCode, root, root.name);
        if (library !== undefined && providerComponents.test(library)) {
          return;
        }
        context.report({ message: contextProvider(sourceCode.getText(name.object)), node });
      },
    };
  },
  meta: {
    docs: { description: "A context renders as its own provider, as React 19 allows." },
    type: "problem",
  },
});

export { noContextProvider, noObsoleteReact };
