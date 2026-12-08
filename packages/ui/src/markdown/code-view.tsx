/* CodeView: read-only, syntax-highlighted source code viewer modelled on mdview's code layout. Uses a single
 * `<pre aria-hidden>` gutter column beside one `<pre>` of code (never one DOM row per line) and a reserved top-right
 * gutter for the quiet language label and always-visible CopyButton. */

import { cn } from "cn";
import type { ReactElement } from "react";

import { CopyButton } from "#components/copy-button.tsx";

import {
  exceedsHighlightCap,
  lineCountOf,
  renderHighlighted,
  useHighlightReady,
} from "./highlight.tsx";
import { languageOf, normalizeLanguage } from "./languages.ts";

interface CodeViewProps {
  /** The source code to display and copy verbatim. */
  readonly code: string;
  /** Explicit language name or alias, such as `"typescript"` or `"bash"`. Overrides `filename`. */
  readonly language?: string | undefined;
  /** File path or name used to infer the language when `language` is not given. */
  readonly filename?: string | undefined;
  /** Whether to show the line-number gutter beside the code. Defaults to `true`. */
  readonly lineNumbers?: boolean | undefined;
  /** Whether to show the header bar (`"bar"`, default), omit only the bar (`"none"`), or render flush without border
   * or radius (`"flush"`) inside an existing bordered frame. */
  readonly chrome?: "bar" | "flush" | "none" | undefined;
  /** Accessible name for the horizontally scrollable code region. */
  readonly label?: string | undefined;
  /** Classes that place it: margin, width, and flex or grid placement. */
  readonly className?: string | undefined;
}

/** Builds the newline-joined line numbers string for the single-column gutter. */
function gutterText(count: number): string {
  const lines: string[] = [];
  for (let line = 1; line <= count; line += 1) {
    lines.push(String(line));
  }
  return lines.join("\n");
}

/** Derives a human-readable accessible label for the scrollable code region. */
function labelFor(
  label: string | undefined,
  filename: string | undefined,
  resolved: string | undefined,
): string {
  if (label !== undefined) {
    return label;
  }
  if (filename !== undefined) {
    return `Source code of ${filename}`;
  }
  return resolved === undefined ? "Source code" : `${resolved} code`;
}

/** Shared header strip for CodeView and fenced Markdown code blocks: language, line count and labelled Copy. */
function CodeFrameBar({
  code,
  label,
  lines,
  resolved,
}: {
  readonly code: string;
  readonly label: string;
  readonly lines: number;
  readonly resolved: string | undefined;
}): ReactElement {
  const meta = `${resolved ?? "text"}${lines > 1 ? ` · ${String(lines)} lines` : ""}`;
  return (
    <div className="flex h-(--control-sm-height) items-center justify-between gap-2 border-b border-edge px-3">
      <span className="font-mono text-2xs text-muted-foreground select-none">{meta}</span>
      <CopyButton value={code} label={`Copy ${label}`} text="Copy" variant="ghost" size="xs" />
    </div>
  );
}

/** Scrollable code figure with optional sticky line-number gutter. */
function CodeViewFigure({
  code,
  lineNumbers,
  lines,
  ready,
  regionLabel,
  resolved,
}: {
  readonly code: string;
  readonly lineNumbers: boolean;
  readonly lines: number;
  readonly ready: boolean;
  readonly regionLabel: string;
  readonly resolved: string | undefined;
}): ReactElement {
  return (
    <figure
      aria-label={regionLabel}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable region must be keyboard focusable (axe scrollable-region-focusable).
      tabIndex={0}
      className="m-0 overflow-x-auto rounded-md py-2 font-mono text-xs leading-5 focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
    >
      <div className="flex min-w-max">
        {lineNumbers && (
          <pre
            aria-hidden="true"
            className="sticky left-0 z-raised m-0 min-w-10 shrink-0 border-r border-edge bg-muted px-3 text-right text-muted-foreground select-none"
          >
            {gutterText(lines)}
          </pre>
        )}
        <pre className="m-0 flex-1 pr-4 pl-3">
          <code>{renderHighlighted(code, resolved, ready)}</code>
        </pre>
      </div>
    </figure>
  );
}

/** Read-only, syntax-highlighted source code viewer with line numbers and one-click copy.
 *
 * @use For displaying read-only source files, configuration previews, CLI commands, or raw Markdown source. For
 * rendered Markdown prose, use Markdown.
 * @see Markdown, CopyButton, languageOf
 *
 * @example
 * ```tsx
 * import { CodeView } from "@basis/ui/markdown";
 *
 * <CodeView code={'const port = 8080;\nconsole.log(port);'} language="typescript" />;
 * ```
 */
function CodeView({
  code,
  language,
  filename,
  lineNumbers = true,
  chrome = "bar",
  label,
  className,
}: CodeViewProps): ReactElement {
  const resolved =
    normalizeLanguage(language) ?? (filename === undefined ? undefined : languageOf(filename));
  const capped = resolved !== undefined && exceedsHighlightCap(code);
  const ready = useHighlightReady(resolved !== undefined && !capped);
  const regionLabel = labelFor(label, filename, resolved);
  const lines = lineCountOf(code);

  return (
    <div
      data-slot="code-view"
      className={cn(
        "overflow-hidden bg-muted",
        chrome !== "flush" && "rounded-md border border-edge",
        className,
      )}
    >
      {chrome === "bar" && (
        <CodeFrameBar code={code} label={regionLabel} lines={lines} resolved={resolved} />
      )}
      <CodeViewFigure
        code={code}
        lineNumbers={lineNumbers}
        lines={lines}
        ready={ready}
        regionLabel={regionLabel}
        resolved={resolved}
      />
      {capped && (
        <p className="border-t border-edge px-3 py-1 text-xs text-muted-foreground">
          Syntax highlighting skipped for a large file ({String(lines)} lines).
        </p>
      )}
    </div>
  );
}

export { CodeFrameBar, CodeView };
export type { CodeViewProps };
