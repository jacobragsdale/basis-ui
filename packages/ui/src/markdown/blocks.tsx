/* Block-level Markdown renderer built on existing @basis/ui components (Typography, Table, Alert, Separator,
 * CopyButton) and CodeView/MermaidBlock so Markdown looks native to every theme and keeps CSS overhead tiny. */

import type { Token, Tokens } from "marked";
import { Fragment } from "react";
import type { ReactNode } from "react";

import { Separator } from "#components/separator.tsx";
import { TypographyP } from "#components/typography.ts";

import { renderCodeBlock, renderHeading } from "./blocks-heading.tsx";
import type { HeadingStart } from "./blocks-heading.tsx";
import { findDetailsClose, matchDetailsOpen, renderDetails, renderList } from "./blocks-list.tsx";
import { matchGithubAlert, renderGithubAlert, renderTable } from "./blocks-table.tsx";
import { matchHtmlTag } from "./html-matcher.ts";
import { renderInlineTokens } from "./inline.tsx";
import type { InlineContext } from "./inline.tsx";
import type { MermaidLoader } from "./mermaid-block.tsx";
import {
  isBlockquoteToken,
  isCodeToken,
  isHeadingToken,
  isListToken,
  isParagraphToken,
  isTableToken,
  isTextToken,
} from "./tokens.ts";

interface BlockContext extends InlineContext {
  readonly headingStart: HeadingStart;
  readonly anchors: boolean;
  readonly highlightReady: boolean;
  readonly diagrams?: MermaidLoader | undefined;
  readonly slugCounts: Map<string, number>;
}

type BlockRenderer = (tokens: readonly Token[], ctx: BlockContext, prefix: string) => ReactNode;

/** Renders a blockquote or GitHub Alert callout. */
function renderBlockquote(options: {
  readonly token: Tokens.Blockquote;
  readonly ctx: BlockContext;
  readonly key: string;
  readonly recurse: BlockRenderer;
}): ReactNode {
  const { ctx, key, recurse, token } = options;
  const alert = matchGithubAlert(token.tokens);
  if (alert !== undefined) {
    return renderGithubAlert(alert.meta, recurse(alert.body, ctx, `${key}-a`), key);
  }
  return (
    <blockquote key={key} className="space-y-2 border-l-2 border-border pl-4 text-muted-foreground">
      {recurse(token.tokens, ctx, `${key}-bq`)}
    </blockquote>
  );
}

/** Renders structural block tokens (code, blockquote, table, list, hr). */
function renderStructuredBlock(options: {
  readonly token: Token;
  readonly ctx: BlockContext;
  readonly key: string;
  readonly recurse: BlockRenderer;
}): ReactNode {
  const { ctx, key, recurse, token } = options;
  if (isCodeToken(token)) {
    return renderCodeBlock({
      diagrams: ctx.diagrams,
      highlightReady: ctx.highlightReady,
      key,
      token,
    });
  }
  if (isBlockquoteToken(token)) {
    return renderBlockquote({ ctx, key, recurse, token });
  }
  if (isTableToken(token)) {
    return renderTable(token, ctx, key);
  }
  if (isListToken(token)) {
    return renderList({ ctx, key, recurse, token });
  }
  return token.type === "hr" ? (
    <Separator key={key} />
  ) : (
    <TypographyP key={key}>{token.raw}</TypographyP>
  );
}

/** Renders one non-HTML block token. */
function renderOneBlock(options: {
  readonly token: Token;
  readonly ctx: BlockContext;
  readonly key: string;
  readonly recurse: BlockRenderer;
}): ReactNode {
  const { ctx, key, token } = options;
  if (token.type === "space") {
    return null;
  }
  if (isHeadingToken(token)) {
    return renderHeading({
      anchors: ctx.anchors,
      ctx,
      headingStart: ctx.headingStart,
      key,
      slugCounts: ctx.slugCounts,
      token,
    });
  }
  if (isParagraphToken(token)) {
    return (
      <TypographyP key={key}>
        {token.tokens === undefined
          ? token.text
          : renderInlineTokens(token.tokens, ctx, `${key}-p`)}
      </TypographyP>
    );
  }
  if (isTextToken(token)) {
    return (
      <span key={key}>
        {token.tokens === undefined
          ? token.text
          : renderInlineTokens(token.tokens, ctx, `${key}-t`)}
      </span>
    );
  }
  return renderStructuredBlock(options);
}

interface HtmlBlockOptions {
  readonly tokens: readonly Token[];
  readonly index: number;
  readonly ctx: BlockContext;
  readonly key: string;
  readonly recurse: BlockRenderer;
}

/** Renders a paired `<details>` block when its matching closing tag exists. */
function tryDetailsBlock(
  options: HtmlBlockOptions,
  opened: { readonly open: boolean; readonly rest: string },
): { readonly node: ReactNode; readonly nextIndex: number } | undefined {
  const closeIndex = findDetailsClose(options.tokens, options.index);
  if (closeIndex <= options.index) {
    return undefined;
  }
  const lead: readonly Token[] =
    opened.rest === "" ? [] : [{ raw: opened.rest, text: opened.rest, type: "html" }];
  return {
    nextIndex: closeIndex,
    node: renderDetails({
      ctx: options.ctx,
      innerTokens: [...lead, ...options.tokens.slice(options.index + 1, closeIndex)],
      key: options.key,
      openByDefault: opened.open,
      recurse: options.recurse,
    }),
  };
}

/** Renders one HTML block token (`<details>` or safe inline HTML), returning the next loop index. */
function renderHtmlBlock(options: HtmlBlockOptions): {
  readonly node: ReactNode;
  readonly nextIndex: number;
} {
  const token = options.tokens[options.index];
  const opened = token === undefined ? undefined : matchDetailsOpen(token.raw);
  const details = opened === undefined ? undefined : tryDetailsBlock(options, opened);
  if (details !== undefined) {
    return details;
  }
  if (token === undefined || matchHtmlTag(token.raw).kind === "comment") {
    return { nextIndex: options.index, node: null };
  }
  return {
    nextIndex: options.index,
    node: (
      <TypographyP key={options.key}>
        {renderInlineTokens([token], options.ctx, options.key)}
      </TypographyP>
    ),
  };
}

/** Processes one block position (HTML or Markdown), returning its node and consumed index. */
function stepBlock(options: HtmlBlockOptions): {
  readonly node: ReactNode;
  readonly nextIndex: number;
} {
  const token = options.tokens[options.index];
  if (token === undefined) {
    return { nextIndex: options.index, node: null };
  }
  if (token.type === "html") {
    return renderHtmlBlock(options);
  }
  return {
    nextIndex: options.index,
    node: renderOneBlock({ ctx: options.ctx, key: options.key, recurse: options.recurse, token }),
  };
}

/** Renders a sequence of nested block tokens. */
function renderBlockTokens(tokens: readonly Token[], ctx: BlockContext, prefix: string): ReactNode {
  const out: ReactNode[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const key = `${prefix}-${String(idx)}`;
    const result = stepBlock({ ctx, index: idx, key, recurse: renderBlockTokens, tokens });
    if (result.node !== null) {
      out.push(<Fragment key={key}>{result.node}</Fragment>);
    }
    idx = result.nextIndex;
  }
  return out;
}

/** Renders top-level document blocks wrapped in `content-auto` for long-document Citrix scrolling performance. */
function renderTopLevelBlocks(
  tokens: readonly Token[],
  ctx: BlockContext,
  prefix: string,
): ReactNode {
  const out: ReactNode[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const key = `${prefix}-${String(idx)}`;
    const result = stepBlock({ ctx, index: idx, key, recurse: renderBlockTokens, tokens });
    if (result.node !== null) {
      out.push(
        <div key={key} className="content-auto">
          {result.node}
        </div>,
      );
    }
    idx = result.nextIndex;
  }
  return out;
}

export { renderFootnotes } from "./blocks-list.tsx";
export { renderBlockTokens, renderTopLevelBlocks };
export type { BlockContext, BlockRenderer };
