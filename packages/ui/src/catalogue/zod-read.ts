/* What zod.ts reads a schema with: the side of it a type is, how deep it has gone into schemas named inside schemas,
 * a call's parts, as `.nullable()` on `z.string()`, and the schema a variable holds. */

import { child, children, nameOf } from "./ast.ts";
import type { Node, ParsedFile } from "./ast.ts";
import type { References } from "./references.ts";
import { resolveName, valueDeclaration } from "./modules.ts";

/** Which side of a schema a type is: what it accepts (`z.input`) or what it gives (`z.output`, `z.infer`). */
type Side = "input" | "output";

interface ZodRead {
  readonly file: ParsedFile;
  readonly side: Side;
  readonly references: References;
  readonly depth: number;
  /** The reading itself, for a schema inside a schema. */
  readonly type: (node: Node, read: ZodRead) => string;
}

const maxDepth = 6;

/** A call's method name and the expression it is called on, as in `.nullable()` on `z.string()`. */
function callParts(node: Node): { method: string; target: Node | undefined; args: Node[] } {
  const callee = child(node, "callee");
  return {
    args: children(node, "arguments"),
    method: nameOf(child(callee, "property")) ?? "",
    target: child(callee, "object"),
  };
}

/** The schema a variable holds, as its initializer, with the file it is declared in. */
function schemaInit(file: ParsedFile, node: Node): { file: ParsedFile; init: Node } | undefined {
  const entity = resolveName(file, node);
  const declaration = valueDeclaration(entity);
  const init = child(children(declaration, "declarations")[0], "init");
  return entity === undefined || init === undefined ? undefined : { file: entity.file, init };
}

export { callParts, maxDepth, schemaInit };
export type { Side, ZodRead };
