/* Lazy syntax highlighting for CodeView and Markdown fenced code blocks. Grammars load once in a dynamic chunk,
 * flipping one shared ready state so every block on a page recolours in one pass with zero layout shift (colour-only
 * theme tokens). Large files above the highlight cap stay plain text so a 1 MB file never stalls a shared vCPU. */

import { Fragment, useEffect, useState } from "react";
import type { ReactNode } from "react";

import type { HighlightNode } from "./highlight-grammars.ts";
import { createByteCache } from "./lru.ts";

/** Files larger than 100 kB or 2,000 lines stay plain text to protect 4-vCPU Citrix desktops. */
const maxHighlightBytes = 100_000;
const maxHighlightLines = 2000;
const cacheMaxEntries = 48;
const cacheMaxBytes = 2_000_000;
const cacheWeightFactor = 4;
const newlineCode = 10;

type HighlightFn = (code: string, language: string) => readonly HighlightNode[];

/** Static mapping of highlight.js scopes to @basis/ui syntax tokens (colour only; functions stay foreground). */
const scopeClasses: Readonly<Record<string, string>> = {
  addition: "text-syntax-added",
  attr: "text-syntax-type",
  attribute: "text-syntax-type",
  built_in: "text-syntax-type",
  bullet: "text-syntax-number",
  class: "text-syntax-type",
  code: "text-syntax-string",
  comment: "text-syntax-comment",
  deletion: "text-syntax-removed",
  doctag: "text-syntax-comment",
  formula: "text-syntax-number",
  keyword: "text-syntax-keyword",
  link: "text-syntax-string",
  literal: "text-syntax-number",
  meta: "text-syntax-comment",
  "meta-keyword": "text-syntax-keyword",
  "meta-string": "text-syntax-string",
  name: "text-syntax-keyword",
  number: "text-syntax-number",
  operator: "text-syntax-keyword",
  params: "text-foreground",
  property: "text-syntax-type",
  punctuation: "text-muted-foreground",
  quote: "text-syntax-comment",
  regexp: "text-syntax-string",
  section: "text-syntax-keyword",
  "selector-attr": "text-syntax-type",
  "selector-class": "text-syntax-type",
  "selector-id": "text-syntax-type",
  "selector-pseudo": "text-syntax-keyword",
  "selector-tag": "text-syntax-keyword",
  string: "text-syntax-string",
  subst: "text-foreground",
  symbol: "text-syntax-number",
  tag: "text-syntax-keyword",
  "template-tag": "text-syntax-keyword",
  "template-variable": "text-syntax-type",
  title: "text-foreground",
  type: "text-syntax-type",
  variable: "text-foreground",
};

// Idempotent module-level cache and lazy grammar loader; safe outside component render bodies.
const tokenCache = createByteCache<readonly HighlightNode[]>({
  maxBytes: cacheMaxBytes,
  maxEntries: cacheMaxEntries,
});

let highlightFn: HighlightFn | null = null;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

const noop = (): void => {
  // No cleanup required.
};

/** Triggers the one-time dynamic import of the grammar chunk and notifies subscribers on load. */
function ensureHighlighter(): void {
  if (highlightFn !== null || loadPromise !== null) {
    return;
  }
  const load = async (): Promise<void> => {
    try {
      const mod = await import("./highlight-grammars.ts");
      highlightFn = mod.highlightCode;
      for (const notify of listeners) {
        notify();
      }
    } catch {
      loadPromise = null;
    }
  };
  loadPromise = load();
}

/** Subscribes a component to the lazy grammar chunk so all code blocks recolour in one pass when ready. */
function useHighlightReady(needed: boolean): boolean {
  const [loaded, setLoaded] = useState(() => highlightFn !== null);
  useEffect(() => {
    if (!needed || highlightFn !== null) {
      return noop;
    }
    const onLoad = (): void => {
      setLoaded(true);
    };
    listeners.add(onLoad);
    ensureHighlighter();
    return (): void => {
      listeners.delete(onLoad);
    };
  }, [needed]);
  return loaded || highlightFn !== null;
}

/** Counts newline-separated lines in `code`. */
function lineCountOf(code: string): number {
  let count = 1;
  for (let index = 0; index < code.length; index += 1) {
    if (code.codePointAt(index) === newlineCode) {
      count += 1;
    }
  }
  return count;
}

/** Whether `code` exceeds the syntax-highlighting size or line cap. */
function exceedsHighlightCap(code: string): boolean {
  return code.length > maxHighlightBytes || lineCountOf(code) > maxHighlightLines;
}

/** Renders a highlighted token tree as colour-only spans. */
function renderTree(nodes: readonly HighlightNode[], prefix: string): ReactNode {
  return nodes.map((node, index) => {
    const key = `${prefix}-${String(index)}`;
    if (typeof node === "string") {
      return <Fragment key={key}>{node}</Fragment>;
    }
    const cls = scopeClasses[node.scope] ?? "text-foreground";
    return (
      <span key={key} className={cls}>
        {renderTree(node.children, key)}
      </span>
    );
  });
}

/** Renders one diff line with checked status-subtle fills and foreground text. */
function renderDiffLine(line: string, suffix: string, key: string): ReactNode {
  if (line.startsWith("+") && !line.startsWith("+++")) {
    return (
      <span key={key} className="inline-block w-full bg-success-subtle text-foreground">
        {line}
        {suffix}
      </span>
    );
  }
  if (line.startsWith("-") && !line.startsWith("---")) {
    return (
      <span key={key} className="inline-block w-full bg-destructive-subtle text-foreground">
        {line}
        {suffix}
      </span>
    );
  }
  if (line.startsWith("@@")) {
    return (
      <span key={key} className="text-syntax-number">
        {line}
        {suffix}
      </span>
    );
  }
  return (
    <Fragment key={key}>
      {line}
      {suffix}
    </Fragment>
  );
}

/** Renders a diff block line by line. */
function renderDiff(code: string): ReactNode {
  const lines = code.split("\n");
  return lines.map((line, index): ReactNode =>
    renderDiffLine(line, index < lines.length - 1 ? "\n" : "", `diff-${String(index)}`),
  );
}

/** Looks up or computes a cached token tree for `(language, code)`. */
function highlightTokens(
  code: string,
  language: string,
  runner: HighlightFn,
): readonly HighlightNode[] {
  const cacheKey = `${language}\u0000${code}`;
  const cached = tokenCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }
  const tree = runner(code, language);
  tokenCache.set(cacheKey, tree, code.length * cacheWeightFactor);
  return tree;
}

/** Returns highlighted React nodes for `code` when `language` is supported, within cap, and grammars are loaded. */
function renderHighlighted(code: string, language: string | undefined, ready: boolean): ReactNode {
  if (language === undefined || exceedsHighlightCap(code)) {
    return code;
  }
  if (language === "diff") {
    return renderDiff(code);
  }
  if (!ready || highlightFn === null) {
    return code;
  }
  return renderTree(highlightTokens(code, language, highlightFn), "tok");
}

export {
  exceedsHighlightCap,
  lineCountOf,
  maxHighlightBytes,
  maxHighlightLines,
  renderHighlighted,
  useHighlightReady,
};
