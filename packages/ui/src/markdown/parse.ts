/* Markdown tokenization with marked's lexer inside a byte-bounded LRU cache, plus GFM footnote definition extraction,
 * HTML comment stripping, and GitHub-style heading slugification. Pure and idempotent; never executes HTML. */

import { Lexer } from "marked";
import type { Token } from "marked";

import { createByteCache } from "./lru.ts";

interface FootnoteDef {
  readonly id: string;
  readonly text: string;
  readonly tokens: readonly Token[];
}

interface ParsedMarkdown {
  readonly tokens: readonly Token[];
  readonly footnotes: readonly FootnoteDef[];
}

interface PreprocessState {
  readonly kept: string[];
  readonly defs: { readonly id: string; text: string }[];
  activeFence: string | undefined;
  activeFootnote: { readonly id: string; text: string } | undefined;
}

const parseCacheEntries = 8;
const parseCacheBytes = 2_000_000;
const cacheWeightFactor = 4;

// Idempotent module-level parse cache; kept out of component render bodies.
const parseCache = createByteCache<ParsedMarkdown>({
  maxBytes: parseCacheBytes,
  maxEntries: parseCacheEntries,
});

const fenceTogglePattern = /^\s{0,3}(?<fence>`{3,}|~{3,})/u;
const footnoteDefPattern = /^\[\^(?<id>[A-Za-z0-9_-]+)\]:\s*(?<text>.*)$/u;
const continuationPattern = /^(?: {2,}|\t)(?<rest>.*)$/u;
const htmlCommentPattern = /<!--[\s\S]*?-->/gu;

/** Updates fence tracking state for one line, returning whether the line belongs inside or toggles a fence. */
function handleFenceLine(line: string, state: PreprocessState): boolean {
  const fence = fenceTogglePattern.exec(line)?.groups?.["fence"];
  if (fence === undefined) {
    return state.activeFence !== undefined;
  }
  if (state.activeFence === undefined) {
    state.activeFence = fence;
    state.activeFootnote = undefined;
  } else if (
    fence.startsWith(state.activeFence.charAt(0)) &&
    fence.length >= state.activeFence.length
  ) {
    state.activeFence = undefined;
  }
  return true;
}

/** Appends a continuation line to an active footnote definition. */
function appendContinuation(line: string, state: PreprocessState): boolean {
  const match = state.activeFootnote === undefined ? null : continuationPattern.exec(line);
  if (match === null || state.activeFootnote === undefined) {
    return false;
  }
  state.activeFootnote.text = `${state.activeFootnote.text}\n${match.groups?.["rest"] ?? ""}`;
  return true;
}

/** Processes one non-fenced Markdown line for footnotes or comment stripping. */
function handleProseLine(line: string, state: PreprocessState): void {
  const defMatch = footnoteDefPattern.exec(line);
  if (defMatch !== null) {
    const entry = { id: defMatch.groups?.["id"] ?? "", text: defMatch.groups?.["text"] ?? "" };
    state.activeFootnote = entry;
    state.defs.push(entry);
    return;
  }
  if (!appendContinuation(line, state)) {
    state.activeFootnote = undefined;
    state.kept.push(line.replaceAll(htmlCommentPattern, ""));
  }
}

/** Strips HTML comments outside fenced code blocks and collects GFM footnote definitions. */
function preprocess(source: string): {
  readonly cleaned: string;
  readonly rawFootnotes: readonly { readonly id: string; readonly text: string }[];
} {
  const state: PreprocessState = {
    activeFence: undefined,
    activeFootnote: undefined,
    defs: [],
    kept: [],
  };
  for (const line of source.split(/\r?\n/u)) {
    if (handleFenceLine(line, state)) {
      state.kept.push(line);
    } else {
      handleProseLine(line, state);
    }
  }
  return { cleaned: state.kept.join("\n"), rawFootnotes: state.defs };
}

/** Lexes `source` with GFM enabled, caching pure results by content string. */
function parseMarkdown(source: string): ParsedMarkdown {
  const cached = parseCache.get(source);
  if (cached !== undefined) {
    return cached;
  }
  const { cleaned, rawFootnotes } = preprocess(source);
  const tokens = Lexer.lex(cleaned, { breaks: false, gfm: true });
  const footnotes: FootnoteDef[] = rawFootnotes.map((def) => ({
    id: def.id,
    text: def.text,
    tokens: Lexer.lexInline(def.text, { breaks: false, gfm: true }),
  }));
  const parsed: ParsedMarkdown = { footnotes, tokens };
  parseCache.set(source, parsed, source.length * cacheWeightFactor);
  return parsed;
}

/** Produces a deterministic GitHub-style heading slug, deduplicating repeats within one document. */
function slugifyHeading(text: string, counts: Map<string, number>): string {
  const base =
    text
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replaceAll(/\s+/gu, "-") || "section";
  const seen = counts.get(base) ?? 0;
  counts.set(base, seen + 1);
  return seen === 0 ? base : `${base}-${String(seen)}`;
}

export { parseMarkdown, slugifyHeading };
export type { FootnoteDef, ParsedMarkdown };
