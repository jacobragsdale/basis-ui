/* GFM table and GitHub Alert rendering helpers for Markdown, built on @basis/ui Table and Alert. */

import { cn } from "cn";
import { Lexer } from "marked";
import type { Token, Tokens } from "marked";
import type { ReactElement, ReactNode } from "react";

import { Alert, AlertDescription, AlertTitle } from "#components/alert.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#components/table.tsx";
import { CircleExclamationPointIcon } from "#vendor/lucide/circle-exclamation-point.tsx";
import { InfoIcon } from "#vendor/lucide/info.tsx";
import { OctagonXIcon } from "#vendor/lucide/octagon-x.tsx";
import { SparklesIcon } from "#vendor/lucide/sparkles.tsx";
import { TriangleExclamationPointIcon } from "#vendor/lucide/triangle-exclamation-point.tsx";

import { renderInlineTokens } from "./inline.tsx";
import type { InlineContext } from "./inline.tsx";
import { isParagraphToken } from "./tokens.ts";

/** Aligns cell contents without restyling TableHead / TableCell. */
function alignedCell(
  align: "center" | "left" | "right" | null | undefined,
  children: ReactNode,
): ReactElement {
  return (
    <div className={cn(align === "center" && "text-center", align === "right" && "text-right")}>
      {children}
    </div>
  );
}

/** Renders a GFM table inside a keyboard-focusable horizontal scroll section using @basis/ui Table. */
function renderTable(token: Tokens.Table, ctx: InlineContext, key: string): ReactNode {
  return (
    <figure
      key={key}
      aria-label="Table"
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable table must be keyboard focusable.
      tabIndex={0}
      className="m-0 overflow-x-auto rounded-md border border-edge focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
    >
      <Table scroll={false}>
        <TableHeader>
          <TableRow>
            {token.header.map((cell, colIdx) => (
              <TableHead key={`${key}-h-${String(colIdx)}`} variant="prose">
                {alignedCell(
                  token.align[colIdx],
                  renderInlineTokens(cell.tokens, ctx, `${key}-th-${String(colIdx)}`),
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {token.rows.map((row, rowIdx) => (
            <TableRow key={`${key}-r-${String(rowIdx)}`}>
              {row.map((cell, colIdx) => (
                <TableCell key={`${key}-c-${String(rowIdx)}-${String(colIdx)}`} variant="prose">
                  {alignedCell(
                    token.align[colIdx],
                    renderInlineTokens(
                      cell.tokens,
                      ctx,
                      `${key}-td-${String(rowIdx)}-${String(colIdx)}`,
                    ),
                  )}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </figure>
  );
}

const alertHeaderPattern = /^\[!(?<kind>NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\r?\n|$)/u;

interface AlertMeta {
  readonly title: string;
  readonly variant: "default" | "destructive" | "info" | "success" | "warning";
  readonly icon: () => ReactElement;
}

const alertMeta: Readonly<Record<string, AlertMeta>> = {
  CAUTION: {
    icon: () => <OctagonXIcon aria-hidden="true" />,
    title: "Caution",
    variant: "destructive",
  },
  IMPORTANT: {
    icon: () => <CircleExclamationPointIcon aria-hidden="true" />,
    title: "Important",
    variant: "default",
  },
  NOTE: {
    icon: () => <InfoIcon aria-hidden="true" />,
    title: "Note",
    variant: "info",
  },
  TIP: {
    icon: () => <SparklesIcon aria-hidden="true" />,
    title: "Tip",
    variant: "success",
  },
  WARNING: {
    icon: () => <TriangleExclamationPointIcon aria-hidden="true" />,
    title: "Warning",
    variant: "warning",
  },
};

/** Detects a GitHub Alert `[!NOTE]`..`[!CAUTION]` at the start of a blockquote, returning its metadata and body. */
function matchGithubAlert(
  tokens: readonly Token[],
): { readonly meta: AlertMeta; readonly body: readonly Token[] } | undefined {
  const [first, ...rest] = tokens;
  if (first === undefined || !isParagraphToken(first)) {
    return undefined;
  }
  const match = alertHeaderPattern.exec(first.text);
  const meta = match === null ? undefined : alertMeta[match.groups?.["kind"] ?? ""];
  if (match === null || meta === undefined) {
    return undefined;
  }
  const remainder = first.text.slice(match[0].length).trimStart();
  const body: readonly Token[] =
    remainder === ""
      ? rest
      : [
          {
            raw: remainder,
            text: remainder,
            tokens: Lexer.lexInline(remainder),
            type: "paragraph",
          },
          ...rest,
        ];
  return { body, meta };
}

/** Renders a GitHub Alert callout with `appearance="quiet"` and `role="note"`. */
function renderGithubAlert(meta: AlertMeta, children: ReactNode, key: string): ReactNode {
  return (
    <Alert key={key} appearance="quiet" variant={meta.variant} role="note">
      {meta.icon()}
      <AlertTitle>{meta.title}</AlertTitle>
      <AlertDescription>
        <div className="space-y-2 text-foreground">{children}</div>
      </AlertDescription>
    </Alert>
  );
}

export { matchGithubAlert, renderGithubAlert, renderTable };
