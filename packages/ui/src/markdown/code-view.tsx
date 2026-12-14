/* CodeView: lean read-only syntax-highlighted source code viewer using highlight.js + DOMPurify. */

import { cn } from "cn";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import { useMemo } from "react";
import type { ReactElement } from "react";

import { CopyButton } from "#components/copy-button.tsx";

const extMap: Readonly<Record<string, string>> = {
  bash: "bash",
  cjs: "javascript",
  css: "css",
  diff: "diff",
  html: "xml",
  js: "javascript",
  json: "json",
  jsx: "javascript",
  md: "markdown",
  mjs: "javascript",
  ps1: "powershell",
  py: "python",
  rs: "rust",
  sh: "bash",
  sql: "sql",
  toml: "ini",
  ts: "typescript",
  tsx: "typescript",
  xml: "xml",
  yaml: "yaml",
  yml: "yaml",
};

function resolveLanguage(language?: string, filename?: string): string | undefined {
  if (language !== undefined && language.trim() !== "") {
    return language.trim().toLowerCase();
  }
  if (filename === undefined) {
    return undefined;
  }
  const ext = filename.split(".").at(-1)?.toLowerCase();
  return ext === undefined ? undefined : extMap[ext];
}

function highlightCode(code: string, language?: string): string | null {
  if (code.length > 200_000) {
    return null;
  }
  try {
    if (language !== undefined && hljs.getLanguage(language) !== undefined) {
      return DOMPurify.sanitize(hljs.highlight(code, { language }).value);
    }
  } catch {
    return null;
  }
  return null;
}

interface CodeViewProps {
  readonly code: string;
  readonly language?: string | undefined;
  readonly filename?: string | undefined;
  readonly lineNumbers?: boolean | undefined;
  readonly chrome?: "bar" | "flush" | "none" | undefined;
  readonly label?: string | undefined;
  readonly className?: string | undefined;
}

function CodeView({
  code,
  language,
  filename,
  lineNumbers = true,
  chrome = "bar",
  label,
  className,
}: CodeViewProps): ReactElement {
  const resolved = resolveLanguage(language, filename);
  const lines = useMemo(() => code.split(/\r?\n/u).length, [code]);
  const highlighted = useMemo(() => highlightCode(code, resolved), [code, resolved]);
  const regionLabel =
    label ??
    (filename !== undefined
      ? `Source code of ${filename}`
      : resolved !== undefined
        ? `${resolved} code`
        : "Source code");
  const gutter = useMemo(
    () => (lineNumbers ? Array.from({ length: lines }, (_v, i) => String(i + 1)).join("\n") : ""),
    [lineNumbers, lines],
  );

  return (
    <div
      data-slot="code-view"
      className={cn(
        "overflow-hidden bg-muted/40 font-mono text-xs",
        chrome !== "flush" && "rounded-md border border-edge",
        className,
      )}
    >
      {chrome === "bar" ? (
        <div className="flex h-(--control-sm-height) items-center justify-between gap-2 border-b border-edge px-3">
          <span className="font-mono text-2xs text-muted-foreground select-none">
            {`${resolved ?? "text"}${lines > 1 ? ` · ${String(lines)} lines` : ""}`}
          </span>
          <CopyButton
            value={code}
            label={`Copy ${regionLabel}`}
            text="Copy"
            variant="ghost"
            size="xs"
          />
        </div>
      ) : null}
      <figure aria-label={regionLabel} className="overflow-x-auto">
        <div className="flex min-w-max py-3">
          {lineNumbers ? (
            <pre
              aria-hidden="true"
              className="sticky left-0 border-r border-edge/60 bg-muted/60 px-3 text-right text-muted-foreground/70 select-none"
            >
              {gutter}
            </pre>
          ) : null}
          {highlighted !== null ? (
            <pre
              className="px-3 text-foreground"
              // Sanitized by DOMPurify right above.
              dangerouslySetInnerHTML={{ __html: highlighted }}
            />
          ) : (
            <pre className="px-3 text-foreground">{code}</pre>
          )}
        </div>
      </figure>
    </div>
  );
}

export { CodeView, highlightCode, resolveLanguage };
export type { CodeViewProps };
