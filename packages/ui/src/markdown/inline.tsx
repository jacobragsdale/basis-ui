/* Inline Markdown token renderer: bold, italic, strikethrough, inline code, links, images, footnotes, and the fixed
 * raw-HTML inline allowlist (`kbd`, `sub`, `sup`, `br`, `mark`, `ins`, `del`, `abbr`, `img`). */

import type { Token } from "marked";
import { Fragment } from "react";
import type { ReactNode } from "react";

import { Kbd } from "#components/kbd.tsx";
import { TypographyInlineCode } from "#components/typography.ts";

import { matchHtmlTag } from "./html-matcher.ts";
import type { ParsedHtmlTag } from "./html-matcher.ts";
import { MarkdownImage } from "./image.tsx";
import type { LoadImageFn } from "./image.tsx";
import { renderLinkElement, renderTextWithFootnotes } from "./inline-links.tsx";
import {
  isCodespanToken,
  isDelToken,
  isEmToken,
  isEscapeToken,
  isImageToken,
  isLinkToken,
  isStrongToken,
  isTextToken,
} from "./tokens.ts";

interface InlineContext {
  readonly docId: string;
  readonly basePath?: string | undefined;
  readonly onOpenPath?: ((path: string, fragment: string | undefined) => void) | undefined;
  readonly loadImage?: LoadImageFn | undefined;
  readonly linkProtocols?: readonly string[] | undefined;
  readonly externalImages: "allow" | "block";
  readonly footnoteIds: ReadonlySet<string>;
  readonly insideLink: boolean;
}

type TagWrapper = (
  attrs: Readonly<Record<string, string>>,
  children: ReactNode,
  key: string,
) => ReactNode;

const allowlistWrappers: Readonly<Record<string, TagWrapper>> = {
  abbr: (attrs, children, key) => (
    <abbr key={key} title={attrs["title"]}>
      {children}
    </abbr>
  ),
  del: (_attrs, children, key) => <del key={key}>{children}</del>,
  ins: (_attrs, children, key) => <ins key={key}>{children}</ins>,
  kbd: (_attrs, children, key) => <Kbd key={key}>{children}</Kbd>,
  mark: (_attrs, children, key) => (
    <mark key={key} className="rounded-sm bg-highlight px-0.5 text-foreground">
      {children}
    </mark>
  ),
  sub: (_attrs, children, key) => <sub key={key}>{children}</sub>,
  sup: (_attrs, children, key) => <sup key={key}>{children}</sup>,
};

type InlineRenderer = (
  tokens: readonly Token[] | undefined,
  ctx: InlineContext,
  prefix: string,
) => ReactNode;

interface InlineStepOptions {
  readonly tokens: readonly Token[];
  readonly index: number;
  readonly ctx: InlineContext;
  readonly key: string;
  readonly recurse: InlineRenderer;
}

/** Finds the matching closing HTML token index for an allowlisted inline tag. */
function findCloseTag(tokens: readonly Token[], start: number, tag: string): number {
  for (let idx = start + 1; idx < tokens.length; idx += 1) {
    const tok = tokens[idx];
    if (tok?.type === "html") {
      const matched = matchHtmlTag(tok.raw);
      if (matched.kind === "close" && matched.tag === tag) {
        return idx;
      }
    }
  }
  return -1;
}

/** Renders codespan or image inline tokens. */
function renderMediaInline(token: Token, ctx: InlineContext, key: string): ReactNode {
  if (isCodespanToken(token)) {
    return <TypographyInlineCode key={key}>{token.text}</TypographyInlineCode>;
  }
  if (isImageToken(token)) {
    return (
      <MarkdownImage
        key={key}
        src={token.href}
        alt={token.text}
        title={token.title ?? undefined}
        basePath={ctx.basePath}
        externalImages={ctx.externalImages}
        insideLink={ctx.insideLink}
        loadImage={ctx.loadImage}
      />
    );
  }
  return <Fragment key={key}>{token.raw}</Fragment>;
}

/** Renders emphasis, strikethrough, codespan, or image inline tokens. */
function renderFormattedInline(options: {
  readonly token: Token;
  readonly ctx: InlineContext;
  readonly key: string;
  readonly recurse: InlineRenderer;
}): ReactNode {
  const { ctx, key, recurse, token } = options;
  if (isStrongToken(token)) {
    return (
      <strong key={key} className="font-semibold">
        {recurse(token.tokens, ctx, key)}
      </strong>
    );
  }
  if (isEmToken(token)) {
    return <em key={key}>{recurse(token.tokens, ctx, key)}</em>;
  }
  if (isDelToken(token)) {
    return (
      <del key={key} className="text-muted-foreground">
        {recurse(token.tokens, ctx, key)}
      </del>
    );
  }
  return renderMediaInline(token, ctx, key);
}

/** Renders one non-HTML inline token. */
function renderNonHtmlInline(options: {
  readonly token: Token;
  readonly ctx: InlineContext;
  readonly key: string;
  readonly recurse: InlineRenderer;
}): ReactNode {
  const { ctx, key, recurse, token } = options;
  if (isTextToken(token)) {
    return (
      <Fragment key={key}>
        {token.tokens !== undefined && token.tokens.length > 0
          ? recurse(token.tokens, ctx, key)
          : renderTextWithFootnotes(token.text, ctx, key)}
      </Fragment>
    );
  }
  if (isEscapeToken(token) || token.type === "br") {
    return isEscapeToken(token) ? <Fragment key={key}>{token.text}</Fragment> : <br key={key} />;
  }
  if (isLinkToken(token)) {
    return renderLinkElement({
      ctx,
      key,
      label: recurse(token.tokens, { ...ctx, insideLink: true }, `${key}-l`),
      token,
    });
  }
  return renderFormattedInline(options);
}

/** Renders an allowlisted paired inline HTML tag when its closing token exists. */
function tryPairedHtml(
  options: InlineStepOptions,
  matched: Extract<ParsedHtmlTag, { readonly kind: "open" }>,
): { readonly node: ReactNode; readonly nextIndex: number } | undefined {
  const closeIndex = findCloseTag(options.tokens, options.index, matched.tag);
  const wrapper = allowlistWrappers[matched.tag];
  if (closeIndex <= options.index || wrapper === undefined) {
    return undefined;
  }
  const inner = options.recurse(
    options.tokens.slice(options.index + 1, closeIndex),
    options.ctx,
    `${options.key}-in`,
  );
  return { nextIndex: closeIndex, node: wrapper(matched.attrs, inner, options.key) };
}

/** Renders a matched HTML tag token (`br`, `img`, `comment`, or paired allowlisted inline tag). */
function renderMatchedHtml(
  options: InlineStepOptions,
  matched: ParsedHtmlTag,
  raw: string,
): { readonly node: ReactNode; readonly nextIndex: number } {
  const { ctx, index, key } = options;
  if (matched.kind === "comment" || matched.kind === "br") {
    return { nextIndex: index, node: matched.kind === "br" ? <br key={key} /> : null };
  }
  if (matched.kind === "img") {
    return {
      nextIndex: index,
      node: (
        <MarkdownImage
          key={key}
          src={matched.src}
          alt={matched.alt}
          title={matched.title}
          basePath={ctx.basePath}
          externalImages={ctx.externalImages}
          insideLink={ctx.insideLink}
          loadImage={ctx.loadImage}
        />
      ),
    };
  }
  const paired = matched.kind === "open" ? tryPairedHtml(options, matched) : undefined;
  return paired ?? { nextIndex: index, node: <Fragment key={key}>{raw}</Fragment> };
}

/** Processes one inline position (HTML or Markdown), returning its node and consumed index. */
function stepInline(options: InlineStepOptions): {
  readonly node: ReactNode;
  readonly nextIndex: number;
} {
  const token = options.tokens[options.index];
  if (token === undefined) {
    return { nextIndex: options.index, node: null };
  }
  if (token.type === "html") {
    return renderMatchedHtml(options, matchHtmlTag(token.raw), token.raw);
  }
  return {
    nextIndex: options.index,
    node: renderNonHtmlInline({
      ctx: options.ctx,
      key: options.key,
      recurse: options.recurse,
      token,
    }),
  };
}

/** Renders a sequence of inline tokens, pairing allowlisted raw HTML tags safely. */
function renderInlineTokens(
  tokens: readonly Token[] | undefined,
  ctx: InlineContext,
  prefix: string,
): ReactNode {
  if (tokens === undefined || tokens.length === 0) {
    return null;
  }
  const out: ReactNode[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const key = `${prefix}-${String(idx)}`;
    const result = stepInline({ ctx, index: idx, key, recurse: renderInlineTokens, tokens });
    if (result.node !== null) {
      out.push(result.node);
    }
    idx = result.nextIndex;
  }
  return out;
}

export { renderInlineTokens };
export type { InlineContext };
