/* Heading and fenced code block helpers for Markdown, split out to keep each module focused and concise. */

import type { Tokens } from "marked";
import { createElement } from "react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { TypographyH1, TypographyH2, TypographyH3, TypographyH4 } from "#components/typography.ts";

import { CodeFrameBar } from "./code-view.tsx";
import { lineCountOf, renderHighlighted } from "./highlight.tsx";
import { renderInlineTokens } from "./inline.tsx";
import type { InlineContext } from "./inline.tsx";
import { normalizeLanguage } from "./languages.ts";
import { MermaidBlock } from "./mermaid-block.tsx";
import type { MermaidLoader } from "./mermaid-block.tsx";
import { slugifyHeading } from "./parse.ts";

type HeadingStart = "h1" | "h2" | "h3";

interface HeadingOptions {
  readonly token: Tokens.Heading;
  readonly ctx: InlineContext;
  readonly headingStart: HeadingStart;
  readonly anchors: boolean;
  readonly slugCounts: Map<string, number>;
  readonly key: string;
}

const headingTags = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;
const startOffsets: Readonly<Record<HeadingStart, number>> = { h1: 0, h2: 1, h3: 2 };
const depth2 = 2;

const typographyByDepth = {
  1: TypographyH1,
  [depth2]: TypographyH2,
} as const;

/** Builds a Base UI `render` callback producing the shifted semantic heading tag (`h1`..`h6`). */
function headingRenderFn(
  depth: number,
  headingStart: HeadingStart,
): (props: ComponentProps<"h1">) => ReactElement {
  const idx = Math.min(headingTags.length - 1, Math.max(0, depth - 1 + startOffsets[headingStart]));
  const tag = headingTags[idx] ?? "h6";
  return function renderHeadingTag(props: ComponentProps<"h1">): ReactElement {
    return createElement(tag, props);
  };
}

/** Picks the TypographyH* component matching Markdown heading depth. */
function typographyComponentFor(depth: number): typeof TypographyH1 {
  if (depth === 1) {
    return typographyByDepth[1];
  }
  if (depth === depth2) {
    return typographyByDepth[depth2];
  }
  return depth === headingTags.length / depth2 ? TypographyH3 : TypographyH4;
}

/** Renders a Markdown heading using TypographyH1-H4 while shifting its HTML element via `render`. */
function renderHeading(options: HeadingOptions): ReactNode {
  const { anchors, ctx, headingStart, key, slugCounts, token } = options;
  const fullId = `${ctx.docId}-${slugifyHeading(token.text, slugCounts)}`;
  const Heading = typographyComponentFor(token.depth);
  return (
    <Heading
      key={key}
      id={fullId}
      render={headingRenderFn(token.depth, headingStart)}
      className="group/heading"
    >
      {renderInlineTokens(token.tokens, ctx, `${key}-h`)}
      {anchors && (
        <a
          href={`#${fullId}`}
          aria-label={`Link to section ${token.text}`}
          className="ml-2 text-muted-foreground no-underline opacity-0 transition-none group-hover/heading:opacity-100 hover:text-primary focus-visible:opacity-100"
        >
          #
        </a>
      )}
    </Heading>
  );
}

/** Renders a fenced code block (header bar with language, line count and CopyButton, or MermaidBlock for `mermaid`). */
function renderCodeBlock(options: {
  readonly token: Tokens.Code;
  readonly highlightReady: boolean;
  readonly diagrams?: MermaidLoader | undefined;
  readonly key: string;
}): ReactNode {
  const { diagrams, highlightReady, key, token } = options;
  const rawLang = (token.lang ?? "").trim().toLowerCase().split(/\s+/u)[0] ?? "";
  if (rawLang === "mermaid") {
    return <MermaidBlock key={key} code={token.text} diagrams={diagrams} />;
  }
  const resolved = normalizeLanguage(rawLang);
  const label = resolved === undefined ? "Code block" : `${resolved} code block`;
  return (
    <div key={key} className="overflow-hidden rounded-md border border-edge bg-muted">
      <CodeFrameBar
        code={token.text}
        label={label}
        lines={lineCountOf(token.text)}
        resolved={resolved}
      />
      <figure
        aria-label={label}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable code block must be keyboard focusable.
        tabIndex={0}
        className="m-0 overflow-x-auto rounded-md px-3 py-2 font-mono text-xs leading-5 focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
      >
        <pre className="m-0">
          <code>{renderHighlighted(token.text, resolved, highlightReady)}</code>
        </pre>
      </figure>
    </div>
  );
}

export { renderCodeBlock, renderHeading };
export type { HeadingStart };
