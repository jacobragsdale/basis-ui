/* The lazy syntax-highlighting chunk: registers the curated grammar subset once via lowlight so routes without
 * highlighted code pay zero bytes and HTTP/1.1 loads all grammars in one request rather than a per-language waterfall. */

import bash from "highlight.js/lib/languages/bash";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import ini from "highlight.js/lib/languages/ini";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { createLowlight } from "lowlight";

/** One node of a highlighted token tree: plain text or a scoped span of child nodes. */
type HighlightNode =
  | string
  | { readonly scope: string; readonly children: readonly HighlightNode[] };

const lowlight = createLowlight({
  bash,
  csharp,
  css,
  diff,
  dockerfile,
  ini,
  javascript,
  json,
  markdown,
  python,
  rust,
  sql,
  typescript,
  xml,
  yaml,
});

type LowlightChild = ReturnType<typeof lowlight.highlight>["children"][number];

/** Extracts the primary highlight.js scope from a HAST element's `className` property. */
function scopeOf(className: unknown): string {
  if (!Array.isArray(className)) {
    return "";
  }
  const found = className.find(
    (entry): entry is string => typeof entry === "string" && entry.startsWith("hljs-"),
  );
  return found === undefined ? "" : found.slice("hljs-".length);
}

/** Converts lowlight's HAST tree into a minimal serializable token tree. */
function toNodes(children: readonly LowlightChild[]): readonly HighlightNode[] {
  return children.flatMap((child): readonly HighlightNode[] => {
    if (child.type === "text") {
      return [child.value];
    }
    if (child.type === "element") {
      return [{ children: toNodes(child.children), scope: scopeOf(child.properties.className) }];
    }
    return [];
  });
}

/** Highlights `code` using the registered `language` grammar, returning a token tree. */
function highlightCode(code: string, language: string): readonly HighlightNode[] {
  const root = lowlight.highlight(language, code);
  return toNodes(root.children);
}

export { highlightCode };
export type { HighlightNode };
