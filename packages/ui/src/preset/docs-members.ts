/* The parts of `vp run docs NAME` that answer what a test needs to know: the roles and accessible names of the controls
 * a component renders, a class's properties, how it is made and its methods, and a module's functions one a line, each
 * with what it is for, as `@basis/ui/testing`'s helpers are listed. */

import type {
  CatalogueClassMember,
  CatalogueControl,
  CatalogueFunction,
} from "#catalogue/format.ts";

import { cut, propIndent, propLines, width, wrap } from "./docs-text.ts";

/** The widest a control's role and name may be and still have its note beside it. */
const controlWidth = 34;

/** How a control reads in "In a test": `checkbox "Select all rows"`, or `status holding "3 rows"`. */
function controlText(control: CatalogueControl): string {
  return `${control.role}${control.holding === true ? " holding" : ""} ${JSON.stringify(control.name)}`;
}

/** The roles and names of the controls a component renders, which a test queries it by, so an agent never reads the
 * package's built files to learn that a row's checkbox is "Select {rowLabel}". */
function controlLines(controls: readonly CatalogueControl[] | undefined): string[] {
  if (controls === undefined || controls.length === 0) {
    return [];
  }
  const column = Math.min(
    propIndent + Math.max(...controls.map((control) => controlText(control).length)) + propIndent,
    propIndent + controlWidth + propIndent,
  );
  return [
    "",
    "In a test, its controls by role and accessible name, as screen.getByRole(ROLE, { name: NAME }); ROLE holding",
    "TEXT is an element of that role whose text is TEXT, and {braces} stand for the prop or value the name is made from:",
    ...controls.flatMap((control) => {
      const signature = `${" ".repeat(propIndent)}${controlText(control)}`;
      const about = wrap(control.note, "", width - column);
      const [first = "", ...rest] = about;
      const beside = signature.length <= column - propIndent;
      return [
        beside ? `${signature.padEnd(column)}${first}`.trimEnd() : signature,
        ...(beside ? rest : about).map((line) => `${" ".repeat(column)}${line}`),
      ];
    }),
  ];
}

/** The members an error class has from `Error`, which every error has, named once rather than listed. */
const errorMembers = "Also has Error's message, name, cause and stack.";

/** A class's constructor or methods, each signature with its description under it. */
function memberLines(title: string, members: readonly CatalogueClassMember[]): string[] {
  return members.length === 0
    ? []
    : [
        "",
        title,
        ...members.flatMap((member) => [
          ...wrap(member.signature, "  "),
          ...wrap(member.description, "    "),
        ]),
      ];
}

/** A class's properties, how it is made and its methods, so an agent reads `ApiError`'s `status` and `problem` here
 * rather than in the package's declaration files. */
function classLines(fn: CatalogueFunction): string[] {
  const properties = fn.properties ?? [];
  const isError = /\bextends \w*Error\b/u.test(fn.signature);
  const propertyLines =
    properties.length === 0 ? [] : ["", "Properties:", ...propLines(properties)];
  const errorLines = properties.length === 0 ? ["", errorMembers] : wrap(errorMembers, "  ");
  return [
    ...propertyLines,
    ...(isError ? errorLines : []),
    ...memberLines("Made with:", fn.construct === undefined ? [] : [fn.construct]),
    ...memberLines("Methods:", fn.methods ?? []),
  ];
}

/** The text of every class member's type, which the types line names. */
function memberSources(fn: CatalogueFunction): string[] {
  return [
    ...(fn.properties ?? []).map((property) => property.type),
    ...[fn.construct, ...(fn.methods ?? [])].map((member) => member?.signature ?? ""),
  ];
}

/** The most functions a module's view lists one a line, with what each is for, as `@basis/ui/testing`'s helpers;
 * a module with more lists their names. */
const maxListed = 30;

/** Each function, one a line, with the start of what it is for and, when its purpose only says whose it is, of its use. */
function functionLines(functions: readonly CatalogueFunction[]): string[] {
  const nameWidth = Math.max(...functions.map((fn) => fn.name.length));
  return functions.map((fn) => {
    const about = fn.purpose.includes("re-exported") && fn.use !== undefined ? fn.use : fn.purpose;
    return cut(`  ${fn.name.padEnd(nameWidth)}  ${about}`, width);
  });
}

export { classLines, controlLines, functionLines, maxListed, memberSources };
