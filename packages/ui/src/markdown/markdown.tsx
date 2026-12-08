/* Markdown: read-only, GitHub-Flavored Markdown body component modelled on mdview's calm visual rhythm and built
 * strictly on @basis/ui's components and OKLCH tokens. Renders the body only — callers compose whole-document copy
 * buttons or Rendered/Raw tabs with CopyButton, Tabs and CodeView. */

import { cn } from "cn";
import type { Token } from "marked";
import { useId } from "react";
import type { ReactElement } from "react";

import { renderFootnotes, renderTopLevelBlocks } from "./blocks.tsx";
import type { BlockContext } from "./blocks.tsx";
import type { HeadingStart } from "./blocks-heading.tsx";
import { CodeView } from "./code-view.tsx";
import { splitFrontmatter } from "./frontmatter.ts";
import { useHighlightReady } from "./highlight.tsx";
import type { LoadImageFn } from "./image.tsx";
import { normalizeLanguage } from "./languages.ts";
import type { MermaidLoader } from "./mermaid-block.tsx";
import { parseMarkdown } from "./parse.ts";
import type { ParsedMarkdown } from "./parse.ts";
import { childTokensOf, isCodeToken, isHeadingToken, isListToken } from "./tokens.ts";

interface MarkdownProps {
  /** The Markdown source to render (read-only). */
  readonly content: string;
  /** This document's path inside its archive, such as `"skills/pdf/SKILL.md"`, for resolving relative links and images. */
  readonly basePath?: string | undefined;
  /** Called when the user clicks a relative link to another file in the archive. */
  readonly onOpenPath?: ((path: string, fragment: string | undefined) => void) | undefined;
  /** Fetches bytes for a relative archive image by resolved path. Without it, relative images show their alt text. */
  readonly loadImage?: LoadImageFn | undefined;
  /** Link URL schemes allowed besides relative paths. Defaults to `["http:", "https:", "mailto:"]`. */
  readonly linkProtocols?: readonly string[] | undefined;
  /** Policy for images hosted on external origins. Defaults to `"block"` (rendered as a safe link). */
  readonly externalImages?: "allow" | "block" | undefined;
  /** Semantic HTML heading level for Markdown `#`. Defaults to `"h2"`, nesting cleanly under a page's `<h1>`. */
  readonly headingStart?: HeadingStart | undefined;
  /** Whether to show (`"show"`, default) or omit (`"hide"`) a leading `#` H1 heading when the host page already
   * renders the document's title. The raw Markdown source keeps it. */
  readonly leadingTitle?: "hide" | "show" | undefined;
  /** Whether headings display hoverable/focusable `#` section anchor links. Defaults to `false`. */
  readonly anchors?: boolean | undefined;
  /** How to treat leading YAML frontmatter (`--- ... ---`): `"strip"` (default) or `"show"` as highlighted YAML. */
  readonly frontmatter?: "show" | "strip" | undefined;
  /** Reading width: `"prose"` (default, capped at a calm reading measure) or `"full"`. */
  readonly width?: "full" | "prose" | undefined;
  /** Optional dynamic loader for Mermaid diagrams, such as `() => import("mermaid")`. */
  readonly diagrams?: MermaidLoader | undefined;
  /** Classes that place it: margin, width, and flex or grid placement. */
  readonly className?: string | undefined;
}

/** Walks block tokens to check whether any fenced code block requests a supported syntax grammar. */
function hasHighlightableCode(tokens: readonly Token[]): boolean {
  return tokens.some((token) => {
    if (isCodeToken(token)) {
      const lang = normalizeLanguage(token.lang);
      return lang !== undefined && lang !== "diff";
    }
    if (isListToken(token)) {
      return token.items.some((item) => hasHighlightableCode(item.tokens));
    }
    const nested = childTokensOf(token);
    return nested !== undefined && hasHighlightableCode(nested);
  });
}

/** Assembles the BlockContext passed through the stateless block/inline renderers. */
function buildContext(
  props: MarkdownProps,
  parsed: ParsedMarkdown,
  runtime: {
    readonly docId: string;
    readonly headingStart: HeadingStart;
    readonly highlightReady: boolean;
  },
): BlockContext {
  return {
    anchors: props.anchors ?? false,
    basePath: props.basePath,
    diagrams: props.diagrams,
    docId: runtime.docId,
    externalImages: props.externalImages ?? "block",
    footnoteIds: new Set(parsed.footnotes.map((fn) => fn.id)),
    headingStart: runtime.headingStart,
    highlightReady: runtime.highlightReady,
    insideLink: false,
    linkProtocols: props.linkProtocols,
    loadImage: props.loadImage,
    onOpenPath: props.onOpenPath,
    proseCap: (props.width ?? "prose") === "prose",
    slugCounts: new Map(),
  };
}

/** Drops the first visible depth-1 heading token when `leadingTitle="hide"` is requested. */
function trimLeadingTitle(
  tokens: readonly Token[],
  leadingTitle: "hide" | "show",
): { readonly stripped: boolean; readonly tokens: readonly Token[] } {
  if (leadingTitle !== "hide") {
    return { stripped: false, tokens };
  }
  const firstIdx = tokens.findIndex((tok) => tok.type !== "space");
  const first = firstIdx === -1 ? undefined : tokens[firstIdx];
  if (first !== undefined && isHeadingToken(first) && first.depth === 1) {
    return {
      stripped: true,
      tokens: [...tokens.slice(0, firstIdx), ...tokens.slice(firstIdx + 1)],
    };
  }
  return { stripped: false, tokens };
}

/** Read-only GitHub-Flavored Markdown body with syntax-highlighted code blocks, alerts, tables, safe images and
 * optional lazy Mermaid diagrams.
 *
 * @use For rendering read-only documentation, READMEs, skill guides and help topics. Compose whole-document copy or a
 * Rendered/Raw view beside it using CopyButton, Tabs and CodeView. Never for editing.
 * @see CodeView, CopyButton, splitFrontmatter
 *
 * @example
 * ```tsx
 * import { Markdown } from "@basis/ui/markdown";
 *
 * <Markdown content={"# Overview\n\n> [!NOTE]\n> Uses **GFM** tables and `code`."} />;
 * ```
 */
function Markdown(props: MarkdownProps): ReactElement {
  const {
    className,
    content,
    frontmatter = "strip",
    headingStart = "h2",
    leadingTitle = "show",
    width = "prose",
  } = props;
  const docId = useId().replaceAll(":", "");
  const split = splitFrontmatter(content);
  const parsed = parseMarkdown(split.body);
  const { stripped, tokens: visibleTokens } = trimLeadingTitle(parsed.tokens, leadingTitle);
  const effectiveHeadingStart: HeadingStart =
    stripped && headingStart === "h2" ? "h1" : headingStart;
  const needsHighlight =
    (frontmatter === "show" && split.frontmatter !== undefined) ||
    hasHighlightableCode(visibleTokens);
  const highlightReady = useHighlightReady(needsHighlight);
  const ctx = buildContext(props, parsed, {
    docId,
    headingStart: effectiveHeadingStart,
    highlightReady,
  });

  return (
    <div
      data-slot="markdown"
      data-width={width}
      className={cn(
        "space-y-4 text-sm leading-6 text-foreground",
        width === "prose" && "max-w-4xl",
        className,
      )}
    >
      {frontmatter === "show" && split.frontmatter !== undefined && (
        <CodeView
          code={split.frontmatter}
          language="yaml"
          lineNumbers={false}
          label="Frontmatter"
        />
      )}
      {renderTopLevelBlocks(visibleTokens, ctx, "b")}
      {renderFootnotes(parsed.footnotes, ctx, ctx.proseCap)}
    </div>
  );
}

export { Markdown };
export type { MarkdownProps };
