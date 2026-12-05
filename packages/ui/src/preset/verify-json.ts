/* The JSON report a tool prints, read past what it prints around it: a note before it, which may hold a brace, and a
 * line after it. Oxlint's report spans several lines; Vitest's and the build's are one. */

/** A string of JSON, which may hold a brace, or a brace. */
const jsonToken = /"(?:[^"\\]|\\.)*"|[{}]/gu;
const braceDepth: ReadonlyMap<string, number> = new Map([
  ["{", 1],
  ["}", -1],
]);

/** Where an object of JSON may begin in `text`: its first `{`, and each `{` that begins a line. */
function objectStarts(text: string): readonly number[] {
  const atLines = [...text.matchAll(/^[ \t]*\{/gmu)].map(
    ({ 0: found, index }) => index + found.length - 1,
  );
  return [...new Set([text.indexOf("{"), ...atLines])].filter((start) => start !== -1);
}

/** Just past the `}` that closes the `{` at `start`, its braces counted outside strings, or -1 where none does. */
function objectEnd(text: string, start: number): number {
  const tokens = new RegExp(jsonToken.source, "gu");
  tokens.lastIndex = start;
  let depth = 0;
  for (let token = tokens.exec(text); token !== null; token = tokens.exec(text)) {
    depth += braceDepth.get(token[0]) ?? 0;
    if (depth === 0) {
      return tokens.lastIndex;
    }
  }
  return -1;
}

/** `text` read as JSON, or `undefined`. */
function parsedJson(text: string): unknown {
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return undefined;
  }
}

/** The first object of JSON in `text`, past any note a tool prints before it, a `{` in the note among it, and before
 * any line it prints after it, or `undefined`. */
function jsonIn(text: string): unknown {
  for (const start of objectStarts(text)) {
    const end = objectEnd(text, start);
    const parsed = end === -1 ? undefined : parsedJson(text.slice(start, end));
    if (parsed !== undefined) {
      return parsed;
    }
  }
  return undefined;
}

export { jsonIn };
