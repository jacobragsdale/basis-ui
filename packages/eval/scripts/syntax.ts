/* What idioms.ts reads of oxc's syntax tree, which `parseSync` from Vite+ gives in ESTree's shape, with TypeScript's
 * and JSX's nodes: each node's type, its offsets in the source in UTF-16 units, and its fields. */

/** A node of oxc's tree, as far as this harness reads it. */
interface Node {
  readonly type: string;
  readonly start: number;
  readonly end: number;
  readonly [key: string]: unknown;
}

function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && "type" in value && "start" in value;
}

function child(node: Node | undefined, key: string): Node | undefined {
  const value = node?.[key];
  return isNode(value) ? value : undefined;
}

function children(node: Node | undefined, key: string): readonly Node[] {
  const value = node?.[key];
  return Array.isArray(value) ? value.filter((item) => isNode(item)) : [];
}

/** The name an identifier, a JSX identifier or a string literal holds. */
function nameOf(node: Node | undefined): string | undefined {
  const value = node?.type === "Literal" ? node["value"] : node?.["name"];
  return typeof value === "string" ? value : undefined;
}

/** Visits `node` and everything under it, each with its ancestors, the nearest last. */
function walk(
  node: Node,
  ancestors: Node[],
  visit: (node: Node, ancestors: readonly Node[]) => void,
): void {
  visit(node, ancestors);
  ancestors.push(node);
  for (const value of Object.values(node)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (isNode(item)) {
        walk(item, ancestors, visit);
      }
    }
  }
  ancestors.pop();
}

/** The 1-based line `offset` is on. */
function lineOf(source: string, offset: number): number {
  return source.slice(0, offset).split("\n").length;
}

export { child, children, isNode, lineOf, nameOf, walk };
export type { Node };
