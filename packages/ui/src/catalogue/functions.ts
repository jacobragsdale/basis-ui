/* The hooks, functions, classes and constants the catalogue lists beside the components: each with its kind, its
 * signature as its source writes it, what it is for, when to use it and what goes with it, and an example when its doc
 * comment has one. The types a signature names are recorded, so the catalogue defines them. */

import { child, children, docComment, exampleOf, seeOf, summary, tagOf, text } from "./ast.ts";
import type { Node } from "./ast.ts";
import { classMembers } from "./classes.ts";
import type { ExportedName, PublicModule } from "./exports.ts";
import type { CatalogueFunction } from "./format.ts";
import { valueDeclaration } from "./modules.ts";
import type { Found } from "./modules.ts";
import { recordReferences } from "./references.ts";
import type { References } from "./references.ts";

/** What a doc comment says of when to use an entry and what goes with it. */
function guidance(doc: string): { use?: string; with?: string[] } {
  const use = tagOf(doc, "use");
  const see = seeOf(doc);
  return { ...(use === undefined ? {} : { use }), ...(see === undefined ? {} : { with: see }) };
}

const functionTypes = new Set([
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
  "TSDeclareFunction",
]);

function declaratorOf(declaration: Node): Node | undefined {
  return children(declaration, "declarations")[0];
}

/** The function a declaration holds: itself, or a variable's arrow or function. */
function functionNode(declaration: Node): Node | undefined {
  const init =
    declaration.type === "VariableDeclaration"
      ? child(declaratorOf(declaration), "init")
      : declaration;
  return init !== undefined && functionTypes.has(init.type) ? init : undefined;
}

/** What a signature names: an entry's name and the file it is declared in, with where its types are recorded. */
interface Signed {
  readonly name: string;
  readonly found: Found;
  readonly references: References;
}

/** A function's signature, `name<T>(params): Return`, as its source writes it, recording the types it names. */
function functionSignature({ found, name, references }: Signed, fn: Node): string {
  const generics = child(fn, "typeParameters");
  const params = children(fn, "params");
  const returned = child(child(fn, "returnType"), "typeAnnotation");
  for (const part of [generics, ...params, returned]) {
    if (part !== undefined) {
      recordReferences(found.file, part, references);
    }
  }
  const typeParameters = generics === undefined ? "" : text(found.file, generics);
  const result = returned === undefined ? "" : `: ${text(found.file, returned)}`;
  return `${name}${typeParameters}(${params.map((param) => text(found.file, param)).join(", ")})${result}`;
}

/** The longest start of a constant's value a signature shows. */
const shownValue = 100;

/** A constant's signature: its declared type, what it is taken from, or the start of its value. */
function constantSignature({ found, name }: Signed, declaration: Node): string {
  const declarator = declaratorOf(declaration);
  const id = child(declarator, "id");
  const type = child(child(id, "typeAnnotation"), "typeAnnotation");
  const init = child(declarator, "init");
  // A value's doc comments, as on a schema's fields, are its fields' docs, not its signature.
  const value =
    init === undefined
      ? ""
      : text(found.file, init)
          .replaceAll(/\/\*[\s\S]*?\*\/\s*/gu, "")
          .replaceAll(/\s+/gu, " ");
  if (type !== undefined) {
    return `const ${name}: ${text(found.file, type)}`;
  }
  if (id?.type === "ObjectPattern") {
    return `const ${name} = ${value}.${name}`;
  }
  return `const ${name} = ${value.length > shownValue ? `${value.slice(0, shownValue - 1)}…` : value}`;
}

/** A class's signature, with its type parameters and the class it extends, recording the types they name. */
function classSignature({ found, name, references }: Signed, declaration: Node): string {
  const base = child(declaration, "superClass");
  const generics = child(declaration, "typeParameters");
  if (generics !== undefined) {
    recordReferences(found.file, generics, references);
  }
  const typeParameters = generics === undefined ? "" : text(found.file, generics);
  return `class ${name}${typeParameters}${base === undefined ? "" : ` extends ${text(found.file, base)}`}`;
}

function kindOf(name: string, declaration: Node, fn: Node | undefined): CatalogueFunction["kind"] {
  if (declaration.type === "ClassDeclaration") {
    return "class";
  }
  if (fn === undefined) {
    return "constant";
  }
  return /^use[A-Z]/u.test(name) ? "hook" : "function";
}

function signatureOf(signed: Signed, declaration: Node, fn: Node | undefined): string {
  if (fn !== undefined) {
    return functionSignature(signed, fn);
  }
  return declaration.type === "ClassDeclaration"
    ? classSignature(signed, declaration)
    : constantSignature(signed, declaration);
}

/** What a test does with each of Testing Library's functions `@basis/ui/testing` re-exports, after the line that says
 * whose it is, so `vp run docs within` answers how it is used, as the library's own docs would. */
const reexportUses: Readonly<Record<string, string>> = {
  act: "Runs what changes React's state outside an event, as a timer's or a store's, and waits for the updates; `userEvent` and `findBy` queries need none.",
  cleanup:
    "Unmounts what a test rendered; `@basis/ui/testing` runs it after each test, so a test never calls it.",
  render:
    'Renders a component alone, as `render(<StatusDot status="live" />)`; a page at an address takes `renderApp`.',
  screen:
    'Queries the whole document, by role and accessible name first: `screen.getByRole("button", { name: "Save" })`, `findByRole` to wait for data, `queryByRole` to assert something is gone.',
  userEvent:
    'Clicks, types, presses and uploads as a user does, awaited: `await userEvent.click(button)`, `await userEvent.type(field, "100")`, `await userEvent.keyboard("{Enter}")`, `await userEvent.upload(input, file)`.',
  waitFor:
    "Retries an assertion until it passes or times out, for what no `findBy` query waits for, as a request sent: `await waitFor(() => { expect(api.requests).toHaveLength(1); })`.",
  within:
    'Queries inside one element, as a table\'s row or a dialog: `within(screen.getByRole("dialog", { name: "Cancel trade" })).getByRole("button", { name: "Cancel trade" })`.',
};

/** The entry of a name a module re-exports from a library the catalogue does not open, such as Testing Library. */
function reexportEntry(module: PublicModule, { library, name }: ExportedName): CatalogueFunction {
  const use = reexportUses[name];
  return {
    kind: "function",
    module: module.name,
    name,
    purpose:
      library === undefined
        ? ""
        : `${library}'s \`${name}\`, re-exported, so a test imports it from here.`,
    signature: `export { ${name} } from "${library ?? "?"}"`,
    ...(use === undefined ? {} : { use }),
  };
}

/** The catalogue entry of the hook, function, class or constant `name`. */
function functionEntry(
  module: PublicModule,
  exportedName: ExportedName,
  references: References,
): CatalogueFunction {
  const { entity, name } = exportedName;
  const declaration = valueDeclaration(entity);
  if (entity?.kind !== "declarations" || declaration === undefined) {
    return reexportEntry(module, exportedName);
  }
  const fn = functionNode(declaration);
  const doc = docComment(entity.file, declaration);
  const example = exampleOf(doc);
  const members =
    declaration.type === "ClassDeclaration"
      ? classMembers({ file: entity.file, name, references }, declaration)
      : {};
  return {
    ...members,
    kind: kindOf(name, declaration, fn),
    module: module.name,
    name,
    purpose: summary(doc),
    signature: signatureOf({ found: entity, name, references }, declaration, fn),
    ...guidance(doc),
    ...(example === undefined ? {} : { example }),
  };
}

export { functionEntry, guidance };
