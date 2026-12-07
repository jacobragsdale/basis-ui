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

/** Top-right language label and always-visible copy button. */
function CodeViewCorner({
  code,
  regionLabel,
  resolved,
}: {
  readonly code: string;
  readonly regionLabel: string;
  readonly resolved: string | undefined;
}): ReactElement {
  return (
    <div className="pointer-events-none absolute top-1.5 right-2 z-10 flex items-center gap-1.5 rounded-sm bg-muted px-1.5 py-0.5">
      {resolved !== undefined && (
        <span className="font-mono text-2xs text-muted-foreground select-none">{resolved}</span>
      )}
      <CopyButton value={code} label={`Copy ${regionLabel}`} className="pointer-events-auto" />
    </div>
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
      className={cn("relative rounded-md border border-edge bg-muted", className)}
    >
      <CodeViewCorner code={code} regionLabel={regionLabel} resolved={resolved} />
      <figure
        aria-label={regionLabel}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable region must be keyboard focusable (axe scrollable-region-focusable).
        tabIndex={0}
        className="m-0 overflow-x-auto py-3 pr-20 font-mono text-xs leading-5 focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
      >
        <div className="flex min-w-max">
          {lineNumbers && (
            <pre
              aria-hidden="true"
              className="m-0 min-w-10 shrink-0 px-3 text-right text-muted-foreground select-none"
            >
              {gutterText(lines)}
            </pre>
          )}
          <pre className={cn("m-0 flex-1 pr-4", lineNumbers ? "pl-1" : "pl-3")}>
            <code>{renderHighlighted(code, resolved, ready)}</code>
          </pre>
        </div>
      </figure>
      {capped && (
        <p className="border-t border-edge px-3 py-1 text-xs text-muted-foreground">
          Syntax highlighting skipped for a large file ({String(lines)} lines).
        </p>
      )}
    </div>
  );
}

export { CodeView };
export type { CodeViewProps };
