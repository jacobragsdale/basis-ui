/* How `vp run docs NAME` prints one entry of the installed catalogue: a component with what it is for, when to use it,
 * what goes with it, its props, each with its whole description, its variants, the roles and names of the controls it
 * renders, which a test queries, and its family's example; a hook, function or type with its signature or fields, and a
 * class with its properties, constructor and methods; a module with what it exports, each function with what it is
 * for while there are few. `--json` prints the same as JSON. */

import type {
  Catalogue,
  CatalogueComponent,
  CatalogueFunction,
  CatalogueModule,
  CatalogueType,
} from "#catalogue/format.ts";

import {
  classLines,
  controlLines,
  functionLines,
  maxListed,
  memberSources,
} from "./docs-members.ts";
import { propLines, wrap } from "./docs-text.ts";

/** An entry of the catalogue, by its kind. */
type Entry =
  | { readonly kind: "component"; readonly entry: CatalogueComponent }
  | { readonly kind: "function"; readonly entry: CatalogueFunction }
  | { readonly kind: "type"; readonly entry: CatalogueType }
  | { readonly kind: "module"; readonly entry: CatalogueModule };

const maxFamily = 14;

/** The names of the catalogue's types an entry's types name, so the agent can print each. */
function namedTypes(catalogue: Catalogue, sources: readonly string[]): CatalogueType[] {
  const named = new Set(sources.flatMap((source) => source.match(/\b[A-Z]\w*(?:\.\w+)*/gu) ?? []));
  return catalogue.types.filter((type) => named.has(type.name));
}

function typesLine(types: readonly CatalogueType[]): string[] {
  return types.length === 0
    ? []
    : [
        "",
        ...wrap(
          `Types: ${types.map((type) => type.name).join(", ")}. Print one with vp run docs TYPE.`,
        ),
      ];
}

function exampleLines(example: string | undefined): string[] {
  return example === undefined
    ? []
    : [
        "",
        "Example:",
        ...example
          .trimEnd()
          .split("\n")
          .map((line) => `  ${line}`),
      ];
}

function guidanceLines(use: string | undefined, goesWith: readonly string[]): string[] {
  const shown =
    goesWith.length > maxFamily
      ? [...goesWith.slice(0, maxFamily), `and ${String(goesWith.length - maxFamily)} more`]
      : goesWith;
  return [
    ...(use === undefined ? [] : wrap(`Use: ${use}`)),
    ...(shown.length === 0 ? [] : wrap(`Goes with: ${shown.join(", ")}.`)),
  ];
}

/** The family's other members, then what its doc comment says goes with it. */
function companions(catalogue: Catalogue, component: CatalogueComponent): string[] {
  const family = catalogue.components.filter(
    (other) =>
      other.family === component.family &&
      other.module === component.module &&
      other.name !== component.name,
  );
  const main = family.find((other) => other.example !== undefined);
  return [
    ...new Set([...family.map((other) => other.name), ...(component.with ?? main?.with ?? [])]),
  ];
}

function variantLines(component: CatalogueComponent): string[] {
  const variants = Object.entries(component.variants).map(
    ([name, variant]) =>
      `${name}: ${variant.options.join(", ")}${variant.default === null ? "" : ` (default ${variant.default})`}`,
  );
  return variants.length === 0 ? [] : ["", ...wrap(`Variants: ${variants.join("; ")}.`)];
}

function componentText(catalogue: Catalogue, component: CatalogueComponent): string[] {
  const family = catalogue.components.filter(
    (other) => other.family === component.family && other.module === component.module,
  );
  const main = family.find((other) => other.example !== undefined);
  const extended =
    component.extends.length === 0
      ? []
      : wrap(`Also takes: ${component.extends.join(", ")}.`, "  ");
  return [
    `${component.name}, a component from ${component.module}: import { ${component.name} } from "${component.module}";`,
    ...wrap(component.purpose),
    ...guidanceLines(component.use ?? main?.use, companions(catalogue, component)),
    "",
    component.props.length === 0 ? "Props: none of its own." : "Props:",
    ...propLines(component.props),
    ...extended,
    ...variantLines(component),
    ...controlLines(component.controls),
    ...exampleLines(component.example ?? main?.example),
    ...typesLine(
      namedTypes(
        catalogue,
        component.props.map((prop) => prop.type),
      ),
    ),
  ];
}

function functionText(catalogue: Catalogue, fn: CatalogueFunction): string[] {
  return [
    `${fn.name}, a ${fn.kind} from ${fn.module}: import { ${fn.name} } from "${fn.module}";`,
    ...wrap(fn.signature, "  "),
    ...wrap(fn.purpose),
    ...guidanceLines(fn.use, fn.with ?? []),
    ...(fn.kind === "class" ? classLines(fn) : []),
    ...exampleLines(fn.example),
    ...typesLine(namedTypes(catalogue, [fn.signature, ...memberSources(fn)])),
  ];
}

function typeText(catalogue: Catalogue, type: CatalogueType): string[] {
  const importLine = type.exported
    ? `: import type { ${type.name} } from "${type.module}";`
    : `, declared in ${type.module} and not exported`;
  const fields = type.fields ?? [];
  return [
    `${type.name}${type.parameters ?? ""}, a type${importLine}`,
    ...wrap(type.purpose),
    ...(type.definition === undefined ? [] : ["", ...wrap(`= ${type.definition}`, "  ")]),
    ...(fields.length === 0 ? [] : ["", "Fields:", ...propLines(fields)]),
    ...(type.extends === undefined ? [] : wrap(`Also has: ${type.extends.join(", ")}.`, "  ")),
    ...typesLine(
      namedTypes(catalogue, [...fields.map((field) => field.type), type.definition ?? ""]).filter(
        (other) => other.name !== type.name,
      ),
    ),
  ];
}

/** `text` wrapped, after a blank line. */
function paragraph(text: string): string[] {
  return ["", ...wrap(text)];
}

/** The names of a module's entries of one kind, joined. */
function namesIn(
  module: CatalogueModule,
  entries: readonly { readonly module: string; readonly name: string }[],
): string {
  return entries
    .filter((entry) => entry.module === module.name)
    .map((entry) => entry.name)
    .join(", ");
}

function moduleText(catalogue: Catalogue, module: CatalogueModule): string[] {
  const functions = catalogue.functions.filter((fn) => fn.module === module.name);
  const listed = functions.length > 0 && functions.length <= maxListed;
  const sections = [
    ["Components", namesIn(module, catalogue.components)],
    ["Hooks, functions and constants", listed ? "" : namesIn(module, catalogue.functions)],
    [
      "Types",
      namesIn(
        module,
        catalogue.types.filter((type) => type.exported),
      ),
    ],
  ].filter(([, list]) => list !== "");
  return [
    `${module.name}, a module`,
    ...wrap(module.purpose),
    ...(listed ? ["", "Hooks, functions and constants:", ...functionLines(functions)] : []),
    ...sections.flatMap(([title = "", list = ""]) => paragraph(`${title}: ${list}.`)),
    ...(listed ? ["", "Print one with vp run docs NAME, with its example."] : []),
  ];
}

/** What `vp run docs NAME` prints for an entry. */
function entryText(catalogue: Catalogue, found: Entry): string {
  if (found.kind === "component") {
    return componentText(catalogue, found.entry).join("\n");
  }
  if (found.kind === "function") {
    return functionText(catalogue, found.entry).join("\n");
  }
  if (found.kind === "module") {
    return moduleText(catalogue, found.entry).join("\n");
  }
  return typeText(catalogue, found.entry).join("\n");
}

/** What `vp run docs NAME --json` prints for an entry: the entry, and the catalogue's types it names. */
function entryJson(catalogue: Catalogue, found: Entry): string {
  const sources =
    found.kind === "component"
      ? found.entry.props.map((prop) => prop.type)
      : [JSON.stringify(found.entry)];
  const family =
    found.kind === "component"
      ? catalogue.components
          .filter(
            (other) => other.family === found.entry.family && other.module === found.entry.module,
          )
          .map((other) => other.name)
      : undefined;
  const types = namedTypes(catalogue, sources).filter((type) => type.name !== found.entry.name);
  return JSON.stringify(
    {
      kind: found.kind,
      ...found.entry,
      ...(family === undefined ? {} : { familyMembers: family }),
      types,
    },
    undefined,
    2,
  );
}

export { entryJson, entryText };
export type { Entry };
