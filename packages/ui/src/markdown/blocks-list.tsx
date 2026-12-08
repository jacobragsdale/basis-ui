/* List, `<details>` disclosure, and footnote block helpers for Markdown. */

import { cn } from "cn";
import type { Token, Tokens } from "marked";
import type { ReactNode } from "react";

import { CircleCheckIcon } from "#vendor/lucide/circle-check.tsx";
import { CircleIcon } from "#vendor/lucide/circle.tsx";

import type { BlockContext, BlockRenderer } from "./blocks.tsx";
import { renderInlineTokens } from "./inline.tsx";
import type { InlineContext } from "./inline.tsx";
import type { FootnoteDef } from "./parse.ts";

/** Renders a single list item, replacing GFM task checkboxes with accessible icon + sr-only label. */
function renderListItem(options: {
  readonly item: Tokens.ListItem;
  readonly hasTasks: boolean;
  readonly ctx: BlockContext;
  readonly key: string;
  readonly recurse: BlockRenderer;
}): ReactNode {
  const { ctx, hasTasks, item, key, recurse } = options;
  const tokens = item.task ? item.tokens.filter((tok) => tok.type !== "checkbox") : item.tokens;
  const childBlocks = recurse(tokens, ctx, `${key}-li`);
  if (!item.task) {
    return (
      <li key={key} className={cn("space-y-1", hasTasks && "ms-6 list-item list-disc")}>
        {childBlocks}
      </li>
    );
  }
  const checked = item.checked === true;
  return (
    <li key={key} className="flex list-none items-start gap-2">
      <span
        className={
          checked
            ? "flex h-6 shrink-0 items-center text-success"
            : "flex h-6 shrink-0 items-center text-muted-foreground"
        }
      >
        {checked ? (
          <CircleCheckIcon aria-hidden="true" className="size-4" />
        ) : (
          <CircleIcon aria-hidden="true" className="size-4" />
        )}
      </span>
      <span className="sr-only">{checked ? "Done: " : "To do: "}</span>
      <div className="min-w-0 flex-1 space-y-1">{childBlocks}</div>
    </li>
  );
}

/** Renders an ordered or unordered list (including task lists). */
function renderList(options: {
  readonly token: Tokens.List;
  readonly ctx: BlockContext;
  readonly key: string;
  readonly recurse: BlockRenderer;
}): ReactNode {
  const { ctx, key, recurse, token } = options;
  const hasTasks = token.items.some((item) => item.task);
  const items = token.items.map((item, idx): ReactNode =>
    renderListItem({ ctx, hasTasks, item, key: `${key}-${String(idx)}`, recurse }),
  );
  if (token.ordered) {
    const start = typeof token.start === "number" ? token.start : undefined;
    return (
      <ol
        key={key}
        start={start}
        className="ml-6 list-decimal space-y-1 text-sm leading-6 marker:text-muted-foreground marker:tabular-nums"
      >
        {items}
      </ol>
    );
  }
  return (
    <ul
      key={key}
      className={
        hasTasks
          ? "space-y-1 text-sm leading-6 marker:text-muted-foreground"
          : "ml-6 list-disc space-y-1 text-sm leading-6 marker:text-muted-foreground [&_ul]:marker:text-border"
      }
    >
      {items}
    </ul>
  );
}

/** Updates nested `<details>` depth for one HTML token. */
function detailsDepthDelta(raw: string): number {
  const opens = /<details\b/iu.test(raw) ? 1 : 0;
  const closes = /<\/details>/iu.test(raw) ? 1 : 0;
  return opens - closes;
}

/** Finds the matching `</details>` HTML block token index. */
function findDetailsClose(tokens: readonly Token[], start: number): number {
  let depth = 1;
  for (let idx = start + 1; idx < tokens.length; idx += 1) {
    const tok = tokens[idx];
    if (tok?.type === "html") {
      depth += detailsDepthDelta(tok.raw);
      if (depth === 0) {
        return idx;
      }
    }
  }
  return -1;
}

const detailsOpenBlockPattern = /^<details(?<attrs>[^>]*)>(?<rest>[\s\S]*)$/iu;
const summaryBlockPattern = /<summary[^>]*>(?<label>[\s\S]*?)<\/summary>/iu;

/** Detects an opening `<details>` HTML block token (including `<details>\n<summary>...</summary>` in one token). */
function matchDetailsOpen(
  raw: string,
): { readonly open: boolean; readonly rest: string } | undefined {
  const match = detailsOpenBlockPattern.exec(raw.trim());
  if (match === null) {
    return undefined;
  }
  const attrs = match.groups?.["attrs"] ?? "";
  return { open: /\bopen\b/iu.test(attrs), rest: (match.groups?.["rest"] ?? "").trim() };
}

/** Extracts the summary label and remaining body tokens from inside `<details>...</details>`. */
function extractSummary(innerTokens: readonly Token[]): {
  readonly summary: string;
  readonly body: readonly Token[];
} {
  let summary = "Details";
  const body = innerTokens.flatMap((tok): readonly Token[] => {
    const match = tok.type === "html" ? summaryBlockPattern.exec(tok.raw) : null;
    if (match === null) {
      return [tok];
    }
    summary = (match.groups?.["label"] ?? "Details").trim();
    const rest = tok.raw.replace(summaryBlockPattern, "").trim();
    return rest === "" ? [] : [{ raw: rest, text: rest, type: "text" }];
  });
  return { body, summary };
}

/** Renders a `<details>` / `<summary>` disclosure block natively without innerHTML. */
function renderDetails(options: {
  readonly openByDefault: boolean;
  readonly innerTokens: readonly Token[];
  readonly ctx: BlockContext;
  readonly key: string;
  readonly recurse: BlockRenderer;
}): ReactNode {
  const { ctx, innerTokens, key, openByDefault, recurse } = options;
  const { body, summary } = extractSummary(innerTokens);
  return (
    <details
      key={key}
      open={openByDefault}
      className="rounded-md border border-edge bg-card px-3 py-2"
    >
      <summary className="cursor-pointer text-sm font-medium select-none">{summary}</summary>
      <div className="mt-2 space-y-3">{recurse(body, ctx, `${key}-det`)}</div>
    </details>
  );
}

/** Renders extracted GFM footnote definitions at the foot of the document with back-references. */
function renderFootnotes(
  footnotes: readonly FootnoteDef[],
  ctx: InlineContext,
  proseCap = false,
): ReactNode {
  if (footnotes.length === 0) {
    return null;
  }
  return (
    <section
      aria-label="Footnotes"
      className={cn("space-y-2 border-t border-edge pt-4", proseCap && "max-w-prose")}
    >
      <ol className="ml-6 list-decimal space-y-1 text-xs text-muted-foreground marker:tabular-nums">
        {footnotes.map((fn) => (
          <li key={fn.id} id={`${ctx.docId}-fn-${fn.id}`}>
            {renderInlineTokens(fn.tokens, ctx, `fn-${fn.id}`)}{" "}
            <a
              href={`#${ctx.docId}-fnref-${fn.id}`}
              aria-label={`Back to footnote ${fn.id}`}
              className="text-primary underline underline-offset-2"
            >
              {"↩\uFE0E"}
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}

export { findDetailsClose, matchDetailsOpen, renderDetails, renderFootnotes, renderList };
