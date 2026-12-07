/* Fixed-allowlist matcher for the small subset of inline and disclosure HTML that READMEs and skills routinely use:
 * kbd, sub, sup, br, details, summary, mark, ins, del, abbr, and img (routed through the safe image pipeline).
 * Comments are dropped; every other HTML tag is rendered as literal text, never as an element. */

const inlineAllowlist = new Set(["kbd", "sub", "sup", "mark", "ins", "del", "abbr"]);

const openTagPattern = /^<(?<tag>[a-z][a-z0-9]*)(?<attrs>[^>]*)>$/iu;
const closeTagPattern = /^<\/(?<tag>[a-z][a-z0-9]*)\s*>$/iu;
const selfCloseBrPattern = /^<br\s*\/?>$/iu;
const commentOnlyPattern = /^<!--[\s\S]*-->$/u;
const attrPattern =
  /(?<name>[a-z][a-z0-9-]*)(?:\s*=\s*(?:"(?<dq>[^"]*)"|'(?<sq>[^']*)'|(?<bare>[^\s"'=<>`]+)))?/giu;

type ParsedHtmlTag =
  | { readonly kind: "comment" }
  | { readonly kind: "br" }
  | {
      readonly kind: "open";
      readonly tag: string;
      readonly attrs: Readonly<Record<string, string>>;
    }
  | { readonly kind: "close"; readonly tag: string }
  | {
      readonly kind: "img";
      readonly src: string;
      readonly alt: string;
      readonly title: string | undefined;
    }
  | { readonly kind: "details-open"; readonly open: boolean }
  | { readonly kind: "details-close" }
  | { readonly kind: "summary-open" }
  | { readonly kind: "summary-close" }
  | { readonly kind: "literal"; readonly text: string };

/** Parses HTML attributes from a matched tag body into a lower-cased key map. */
function parseAttributes(raw: string): Readonly<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const match of raw.matchAll(attrPattern)) {
    const name = match.groups?.["name"]?.toLowerCase();
    if (name !== undefined) {
      result[name] = match.groups?.["dq"] ?? match.groups?.["sq"] ?? match.groups?.["bare"] ?? "";
    }
  }
  return result;
}

/** Classifies a closing HTML tag against the fixed allowlist. */
function matchCloseTag(tag: string, raw: string): ParsedHtmlTag {
  if (tag === "details") {
    return { kind: "details-close" };
  }
  if (tag === "summary") {
    return { kind: "summary-close" };
  }
  return inlineAllowlist.has(tag) ? { kind: "close", tag } : { kind: "literal", text: raw };
}

/** Classifies an opening or self-closing HTML tag against the fixed allowlist. */
function matchOpenTag(tag: string, rawAttrs: string, raw: string): ParsedHtmlTag {
  const attrs = parseAttributes(rawAttrs.replace(/\/$/u, ""));
  if (tag === "img" && attrs["src"] !== undefined) {
    return {
      alt: attrs["alt"] ?? "",
      kind: "img",
      src: attrs["src"],
      title: attrs["title"] === "" ? undefined : attrs["title"],
    };
  }
  if (tag === "details") {
    return { kind: "details-open", open: "open" in attrs };
  }
  if (tag === "summary") {
    return { kind: "summary-open" };
  }
  return inlineAllowlist.has(tag) ? { attrs, kind: "open", tag } : { kind: "literal", text: raw };
}

/** Classifies a single `html` token from marked's lexer into an allowlisted action or literal text. */
function matchHtmlTag(raw: string): ParsedHtmlTag {
  const trimmed = raw.trim();
  if (commentOnlyPattern.test(trimmed)) {
    return { kind: "comment" };
  }
  if (selfCloseBrPattern.test(trimmed)) {
    return { kind: "br" };
  }
  const closed = closeTagPattern.exec(trimmed);
  if (closed !== null) {
    return matchCloseTag((closed.groups?.["tag"] ?? "").toLowerCase(), raw);
  }
  const opened = openTagPattern.exec(trimmed);
  return opened === null
    ? { kind: "literal", text: raw }
    : matchOpenTag(
        (opened.groups?.["tag"] ?? "").toLowerCase(),
        opened.groups?.["attrs"] ?? "",
        raw,
      );
}

export { inlineAllowlist, matchHtmlTag };
export type { ParsedHtmlTag };
