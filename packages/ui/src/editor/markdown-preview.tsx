/* MarkdownPreview: VS Code / GitHub-style Markdown preview built on markdown-it + DOMPurify + Ink tokens. */

import { cn } from "cn";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import MarkdownIt from "markdown-it";
import { useEffect, useRef } from "react";
import type { ReactElement } from "react";

import type { MermaidLoader } from "#markdown/markdown.tsx";

interface MarkdownPreviewProps {
  readonly content: string;
  readonly diagrams?: MermaidLoader | undefined;
  readonly className?: string | undefined;
}

const CALLOUT_PATTERN = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\r?\n|$)/iu;

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function highlightCode(code: string, lang: string): string {
  if (code.length <= 200_000 && lang !== "" && hljs.getLanguage(lang) !== undefined) {
    try {
      return hljs.highlight(code, { language: lang }).value;
    } catch {
      return escapeHtml(code);
    }
  }
  return escapeHtml(code);
}

function createMarkdownParser(): InstanceType<typeof MarkdownIt> {
  const md = new MarkdownIt({
    breaks: false,
    html: true,
    linkify: true,
    typographer: true,
  });

  md.renderer.rules["fence"] = (tokens, idx) => {
    const token = tokens[idx];
    if (token === undefined) {
      return "";
    }
    const lang = token.info.trim().split(/\s+/u)[0]?.toLowerCase() ?? "";
    const code = token.content;
    if (lang === "mermaid") {
      const encoded = encodeURIComponent(code);
      return `<div data-mermaid="${encoded}" class="my-3 overflow-x-auto rounded-md border border-border bg-card p-3"><pre class="m-0 font-mono text-xs"><code>${escapeHtml(code)}</code></pre></div>\n`;
    }
    const body = highlightCode(code, lang);
    const label = lang === "" ? "text" : escapeHtml(lang);
    const encoded = encodeURIComponent(code);
    return (
      `<div data-code-block class="my-3 overflow-hidden rounded-md border border-border bg-card">` +
      `<div data-code-header class="flex items-center justify-between gap-2 border-b border-edge bg-muted/60 px-3 py-1 font-mono text-2xs text-muted-foreground"><span>${label}</span>` +
      `<button type="button" data-copy-code="${encoded}" aria-label="Copy ${label} code" class="cursor-pointer rounded-sm px-1.5 py-0.5 font-sans text-2xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground">Copy</button>` +
      `</div><pre class="m-0 overflow-x-auto p-3 font-mono text-xs leading-relaxed"><code>${body}</code></pre></div>\n`
    );
  };

  md.core.ruler.after("inline", "basis-task-and-callout", (state) => {
    const { tokens } = state;
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (token === undefined) {
        continue;
      }
      if (token.type === "list_item_open") {
        const inline = tokens[i + 2];
        const firstChild = inline?.children?.[0];
        if (
          inline?.type === "inline" &&
          firstChild?.type === "text" &&
          /^\[[ xX]\] /u.test(firstChild.content)
        ) {
          const checked = firstChild.content[1]?.toLowerCase() === "x";
          firstChild.content = firstChild.content.slice(4);
          token.attrSet("data-task-item", "");
          const box = new state.Token("html_inline", "", 0);
          box.content = `<input type="checkbox" disabled${checked ? " checked" : ""} aria-label="${checked ? "Completed task" : "Incomplete task"}" class="mr-2 align-middle accent-primary">`;
          inline.children?.unshift(box);
        }
      } else if (token.type === "blockquote_open") {
        const inline = tokens[i + 2];
        const firstChild = inline?.children?.[0];
        if (inline?.type === "inline" && firstChild?.type === "text") {
          const match = CALLOUT_PATTERN.exec(firstChild.content);
          const kind = match?.[1]?.toLowerCase();
          if (match !== null && kind !== undefined) {
            token.attrSet("data-callout", kind);
            firstChild.content = firstChild.content.slice(match[0].length);
            const heading = new state.Token("html_inline", "", 0);
            heading.content = `<strong data-callout-title class="mb-1 block text-xs font-semibold tracking-caps uppercase">${kind}</strong>`;
            inline.children?.unshift(heading);
            if (inline.children?.[1]?.type === "softbreak") {
              inline.children.splice(1, 1);
            }
          }
        }
      }
    }
  });

  return md;
}

const parser = createMarkdownParser();

function renderMarkdownHtml(content: string): string {
  const raw = parser.render(content);
  return DOMPurify.sanitize(raw, {
    ADD_ATTR: [
      "data-callout",
      "data-callout-title",
      "data-code-block",
      "data-code-header",
      "data-copy-code",
      "data-mermaid",
      "data-task-item",
    ],
    ADD_TAGS: ["input"],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|\/|#|\.\.?\/|[^:/?#]+(?:\/|$))/iu,
    FORBID_TAGS: ["embed", "iframe", "object", "script", "style"],
  });
}

const previewStyles = cn(
  "space-y-3 p-4 font-sans text-sm leading-relaxed text-foreground",
  "[&_h1]:border-b [&_h1]:border-border [&_h1]:pb-1.5 [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:tracking-heading",
  "[&_h2]:mt-5 [&_h2]:border-b [&_h2]:border-edge [&_h2]:pb-1 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-heading",
  "[&_h3]:mt-4 [&_h3]:text-base [&_h3]:font-semibold [&_h4]:text-sm [&_h4]:font-semibold",
  "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-3 [&_a:hover]:text-primary-hover",
  "[&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5",
  "[&_li[data-task-item]]:-ml-5 [&_li[data-task-item]]:list-none",
  "[&_blockquote]:rounded-r-md [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:bg-muted/50 [&_blockquote]:px-3 [&_blockquote]:py-2 [&_blockquote]:text-muted-foreground",
  "[&_blockquote[data-callout]]:text-foreground",
  "[&_blockquote[data-callout='note']]:border-info [&_blockquote[data-callout='note']]:bg-info-subtle",
  "[&_blockquote[data-callout='tip']]:border-success [&_blockquote[data-callout='tip']]:bg-success-subtle",
  "[&_blockquote[data-callout='important']]:border-primary [&_blockquote[data-callout='important']]:bg-selection",
  "[&_blockquote[data-callout='warning']]:border-warning [&_blockquote[data-callout='warning']]:bg-warning-subtle",
  "[&_blockquote[data-callout='caution']]:border-destructive [&_blockquote[data-callout='caution']]:bg-destructive-subtle",
  "[&_code]:rounded-sm [&_code]:border [&_code]:border-edge [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs",
  "[&_pre_code]:border-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_table]:w-full [&_table]:border-collapse [&_table]:text-xs",
  "[&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold",
  "[&_td]:border [&_td]:border-border [&_td]:px-2.5 [&_td]:py-1.5 [&_tr:nth-child(even)_td]:bg-muted/30",
  "[&_hr]:border-border",
  "[&_.hljs-comment]:text-syntax-comment [&_.hljs-comment]:italic [&_.hljs-quote]:text-syntax-comment",
  "[&_.hljs-keyword]:text-syntax-keyword [&_.hljs-selector-tag]:text-syntax-keyword [&_.hljs-attr]:text-syntax-keyword",
  "[&_.hljs-string]:text-syntax-string [&_.hljs-regexp]:text-syntax-string",
  "[&_.hljs-number]:text-syntax-number [&_.hljs-literal]:text-syntax-number",
  "[&_.hljs-title]:text-syntax-type [&_.hljs-type]:text-syntax-type [&_.hljs-built_in]:text-syntax-type",
  "[&_.hljs-addition]:text-syntax-added [&_.hljs-deletion]:text-syntax-removed",
);

/** Clean VS Code / GitHub-style Markdown preview with DOMPurify sanitization, code copy buttons, and optional Mermaid rendering. */
function MarkdownPreview({ content, diagrams, className }: MarkdownPreviewProps): ReactElement {
  const rootRef = useRef<HTMLDivElement>(null);
  const html = renderMarkdownHtml(content);

  useEffect(() => {
    const root = rootRef.current;
    if (root === null || html === "") {
      return undefined;
    }
    const controller = new AbortController();
    const timers: ReturnType<typeof setTimeout>[] = [];

    const onClick = (event: MouseEvent): void => {
      if (!(event.target instanceof Element)) {
        return;
      }
      const btn = event.target.closest<HTMLButtonElement>("[data-copy-code]");
      if (btn === null) {
        return;
      }
      const code = decodeURIComponent(btn.dataset["copyCode"] ?? "");
      const clipboard = globalThis.navigator?.clipboard;
      if (clipboard === undefined) {
        return;
      }
      void clipboard
        .writeText(code)
        .then(() => {
          btn.textContent = "Copied";
          const timer = setTimeout(() => {
            btn.textContent = "Copy";
          }, 1200);
          timers.push(timer);
          return undefined;
        })
        .catch(() => undefined);
    };
    root.addEventListener("click", onClick);

    if (diagrams !== undefined) {
      const nodes = [...root.querySelectorAll<HTMLElement>("[data-mermaid]")];
      if (nodes.length > 0) {
        void diagrams()
          .then(async (mod) => {
            if (controller.signal.aborted) {
              return undefined;
            }
            const api = mod.default ?? mod;
            const dark = document.documentElement.classList.contains("dark");
            api.initialize?.({
              securityLevel: "strict",
              startOnLoad: false,
              theme: dark ? "dark" : "default",
            });
            if (api.render === undefined) {
              return undefined;
            }
            const renderFn = api.render;
            await Promise.all(
              nodes.map(async (node, idx) => {
                const src = decodeURIComponent(node.dataset["mermaid"] ?? "");
                if (src === "" || controller.signal.aborted) {
                  return;
                }
                const { svg } = await renderFn(`basis-preview-mermaid-${String(idx)}`, src);
                if (!controller.signal.aborted) {
                  node.innerHTML = DOMPurify.sanitize(svg, {
                    USE_PROFILES: { svg: true, svgFilters: true },
                  });
                }
              }),
            );
            return undefined;
          })
          .catch(() => undefined);
      }
    }

    return () => {
      root.removeEventListener("click", onClick);
      controller.abort();
      for (const timer of timers) {
        clearTimeout(timer);
      }
    };
  }, [diagrams, html]);

  return (
    <div
      ref={rootRef}
      data-slot="markdown-preview"
      className={cn(previewStyles, className)}
      // Sanitized by DOMPurify in renderMarkdownHtml.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export { MarkdownPreview, renderMarkdownHtml };
export type { MarkdownPreviewProps };
