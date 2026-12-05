/* The plain text of `vp run docs`: the width it prints to, a line cut or wrapped to it, and a prop's or a field's name
 * and type with its whole description beside them, as an entry's props, a type's fields and a class's properties are
 * printed. */

import type { CatalogueProp } from "#catalogue/format.ts";

const width = 118;
/** The widest a prop's name and type may be and still have its description beside it. */
const signatureWidth = 40;

/** `text` cut to `length` characters, with an ellipsis where it was cut. */
function cut(text: string, length: number): string {
  return text.length <= length ? text : `${text.slice(0, Math.max(0, length - 1))}…`;
}

/** `text` wrapped into lines of at most `length` characters, each starting with `indent`. */
function wrap(text: string, indent = "", length = width): string[] {
  const lines: string[] = [];
  let line = indent;
  for (const word of text.split(/\s+/u).filter((part) => part !== "")) {
    if (line.length + word.length + 1 > length && line.trim() !== "") {
      lines.push(line.trimEnd());
      line = indent;
    }
    line += `${word} `;
  }
  return line.trim() === "" ? lines : [...lines, line.trimEnd()];
}

/** A type as the docs print it: on one line, without the `| undefined` an optional prop adds. */
function shownType(type: string): string {
  return type.replace(/\s*\|\s*undefined$/u, "");
}

/** The indent of a prop's line, and the gap between its type and its description. */
const propIndent = 2;

/** A prop's or a field's name and type, `?` after one that may be left out. */
function signatureOf(prop: CatalogueProp): string {
  return `${prop.name}${prop.optional ? "?" : ""}: ${shownType(prop.type)}`;
}

/** The column the descriptions of `props` start at: after the longest name and type, up to `signatureWidth`. */
function columnOf(props: readonly CatalogueProp[]): number {
  const longest = Math.max(0, ...props.map((prop) => signatureOf(prop).length));
  return propIndent + Math.min(longest, signatureWidth) + propIndent;
}

/** A prop or field: its name and type, then its whole description, beside them from `column`, or under them when they
 * are too long to leave it room. The view of one entry is where an agent reads what a prop does, so nothing is cut. */
function propLine(prop: CatalogueProp, column: number): string[] {
  const signature = `${" ".repeat(propIndent)}${signatureOf(prop)}`;
  const fallback = prop.default === undefined ? "" : ` Default ${prop.default}.`;
  const about = wrap(`${prop.description}${fallback}`.trim(), "", width - column);
  const indent = " ".repeat(column);
  const [first = "", ...rest] = about;
  const beside = signature.length <= column - propIndent;
  return [
    beside ? `${signature.padEnd(column)}${first}`.trimEnd() : signature,
    ...(beside ? rest : about).map((line) => `${indent}${line}`),
  ];
}

/** The props, own first, then those taken from a library, with a line saying which library. */
function propLines(props: readonly CatalogueProp[]): string[] {
  const own = props.filter((prop) => prop.from === undefined);
  const inherited = props.filter((prop) => prop.from !== undefined);
  const [library] = new Set(inherited.map((prop) => prop.from));
  const column = columnOf(props);
  return [
    ...own.flatMap((prop) => propLine(prop, column)),
    ...(inherited.length === 0 ? [] : [`  From ${library ?? "its library"}:`]),
    ...inherited.flatMap((prop) => propLine(prop, column)),
  ];
}

export { cut, propIndent, propLines, width, wrap };
