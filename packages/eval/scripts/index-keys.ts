/* Whether a JSX element's key reads an array's index: the second parameter of the function given to `items.map`,
 * `items.flatMap` or `Array.from(items, …)`, read anywhere in the key, as in `key={index}` or `key={`row-${i}`}`. A
 * name is bound by the nearest function around the key with a parameter of that name, so `ids.map((i) => …)` gives
 * no index, and a local variable that hides an index's name is not seen. */

import { child, children, nameOf, walk } from "./syntax.ts";
import type { Node } from "./syntax.ts";

const callbacks = new Set(["ArrowFunctionExpression", "FunctionExpression"]);

/** The names an expression reads, leaving out the property names of `a.b` and `{ b: … }`. */
function namesRead(expression: Node): ReadonlySet<string> {
  const names = new Set<string>();
  walk(expression, [], (node, ancestors) => {
    const parent = ancestors.at(-1);
    const isMemberName = parent?.type === "MemberExpression" && parent["computed"] === false;
    const isPropertyKey = parent?.type === "Property" && parent["computed"] === false;
    const isName =
      (isMemberName && parent["property"] === node) || (isPropertyKey && parent["key"] === node);
    if (node.type === "Identifier" && !isName) {
      names.add(nameOf(node) ?? "");
    }
  });
  return names;
}

/** Whether `callback`, called by `call`, is given each item's index as its second parameter: the function of
 * `items.map`, `items.flatMap` or `Array.from(items, …)`. */
function takesIndex(callback: Node, call: Node | undefined): boolean {
  const callee = child(call, "callee");
  const method =
    callee?.type === "MemberExpression" ? nameOf(child(callee, "property")) : undefined;
  const args = children(call, "arguments");
  if (call?.type !== "CallExpression" || method === undefined) {
    return false;
  }
  if (method === "from") {
    return nameOf(child(callee, "object")) === "Array" && args[1] === callback;
  }
  return (method === "map" || method === "flatMap") && args[0] === callback;
}

/** Whether `name` is an index: the second parameter of `items.map`'s function, or of another that `takesIndex` names,
 * when that function is the nearest around it with a parameter of that name. */
function isIndex(name: string, ancestors: readonly Node[]): boolean {
  for (let at = ancestors.length - 1; at >= 0; at -= 1) {
    const callback = ancestors[at];
    const params = children(callback, "params");
    const position = params.findIndex(
      (param) => param.type === "Identifier" && nameOf(param) === name,
    );
    if (callback !== undefined && position !== -1) {
      return (
        callbacks.has(callback.type) && position === 1 && takesIndex(callback, ancestors[at - 1])
      );
    }
  }
  return false;
}

/** Whether `key`, the expression of a key's value, reads an index; `ancestors` are the key attribute's. */
function readsIndex(key: Node, ancestors: readonly Node[]): boolean {
  return [...namesRead(key)].some((name) => isIndex(name, ancestors));
}

export { readsIndex };
