/* Inline link and footnote-reference helpers for Markdown, kept separate to keep inline.tsx concise. */

import type { Tokens } from "marked";
import { Fragment } from "react";
import type { ReactNode } from "react";

import type { InlineContext } from "./inline.tsx";
import { classifyLink } from "./urls.ts";

const footnoteRefPattern = /\[\^(?<id>[A-Za-z0-9_-]+)\]/gu;

interface TextMatch {
  readonly id: string;
  readonly start: number;
  readonly end: number;
}

/** Collects valid footnote reference spans inside `text`. */
function findFootnoteMatches(text: string, ids: ReadonlySet<string>): readonly TextMatch[] {
  const found: TextMatch[] = [];
  for (const match of text.matchAll(footnoteRefPattern)) {
    const id = match.groups?.["id"] ?? "";
    if (ids.has(id)) {
      found.push({ end: match.index + match[0].length, id, start: match.index });
    }
  }
  return found;
}

/** Splits text on GFM footnote references `[^id]` when matching footnote definitions exist. */
function renderTextWithFootnotes(text: string, ctx: InlineContext, keyPrefix: string): ReactNode {
  const matches =
    ctx.footnoteIds.size > 0 && text.includes("[^")
      ? findFootnoteMatches(text, ctx.footnoteIds)
      : [];
  if (matches.length === 0) {
    return text;
  }
  let cursor = 0;
  const parts: ReactNode[] = matches.flatMap((entry, idx): readonly ReactNode[] => {
    const before = entry.start > cursor ? text.slice(cursor, entry.start) : "";
    cursor = entry.end;
    return [
      before === "" ? null : <Fragment key={`${keyPrefix}-t-${String(idx)}`}>{before}</Fragment>,
      <sup key={`${keyPrefix}-fn-${String(idx)}`} id={`${ctx.docId}-fnref-${entry.id}`}>
        <a
          href={`#${ctx.docId}-fn-${entry.id}`}
          className="px-0.5 text-primary underline underline-offset-2"
        >
          [{entry.id}]
        </a>
      </sup>,
    ];
  });
  return cursor < text.length
    ? [...parts, <Fragment key={`${keyPrefix}-end`}>{text.slice(cursor)}</Fragment>]
    : parts;
}

/** Renders an external or fragment anchor with consistent link styling. */
function renderAnchor(options: {
  readonly href: string;
  readonly title: string | undefined;
  readonly external: boolean;
  readonly label: ReactNode;
  readonly key: string;
}): ReactNode {
  return (
    <a
      key={options.key}
      href={options.href}
      title={options.title}
      target={options.external ? "_blank" : undefined}
      rel={options.external ? "noopener noreferrer" : undefined}
      className="text-primary underline underline-offset-3 hover:text-primary-hover"
    >
      {options.label}
    </a>
  );
}

/** Renders an archive-relative link button that calls `onOpenPath`. */
function renderArchiveLink(options: {
  readonly path: string;
  readonly fragment: string | undefined;
  readonly onOpen: (path: string, fragment: string | undefined) => void;
  readonly title: string | undefined;
  readonly label: ReactNode;
  readonly key: string;
}): ReactNode {
  return (
    <button
      key={options.key}
      type="button"
      title={options.title}
      onClick={() => {
        options.onOpen(options.path, options.fragment);
      }}
      className="inline cursor-pointer p-0 text-left text-primary underline underline-offset-3 hover:text-primary-hover focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
    >
      {options.label}
    </button>
  );
}

/** Renders a validated Markdown link with pre-rendered label nodes. */
function renderLinkElement(options: {
  readonly token: Tokens.Link;
  readonly label: ReactNode;
  readonly ctx: InlineContext;
  readonly key: string;
}): ReactNode {
  const { ctx, key, label, token } = options;
  const target = classifyLink(token.href, { basePath: ctx.basePath, protocols: ctx.linkProtocols });
  const title = token.title ?? undefined;
  if (target.kind === "fragment") {
    return renderAnchor({
      external: false,
      href: `#${ctx.docId}-${target.fragment}`,
      key,
      label,
      title,
    });
  }
  if (target.kind === "external") {
    return renderAnchor({
      external: target.href.startsWith("http://") || target.href.startsWith("https://"),
      href: target.href,
      key,
      label,
      title,
    });
  }
  if (target.kind === "archive" && ctx.onOpenPath !== undefined) {
    return renderArchiveLink({
      fragment: target.fragment,
      key,
      label,
      onOpen: ctx.onOpenPath,
      path: target.path,
      title,
    });
  }
  return <Fragment key={key}>{label}</Fragment>;
}

export { renderLinkElement, renderTextWithFootnotes };
