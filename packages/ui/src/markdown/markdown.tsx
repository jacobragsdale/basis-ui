/* Markdown: lean read-only GFM renderer backed by marked + DOMPurify + Ink tokens. */

import { cn } from "cn";
import DOMPurify from "dompurify";
import { Marked } from "marked";
import { useEffect, useMemo, useRef } from "react";
import type { ReactElement } from "react";

import { highlightCode } from "./code-view.tsx";
import { splitFrontmatter } from "./frontmatter.ts";

type HeadingStart = "h1" | "h2" | "h3";
type LoadImageFn = (path: string, signal: AbortSignal) => Promise<Blob>;
type MermaidModule = {
  readonly default?: {
    readonly initialize?: (config: Record<string, unknown>) => void;
    readonly render?: (id: string, source: string) => Promise<{ readonly svg: string }>;
  };
  readonly initialize?: (config: Record<string, unknown>) => void;
  readonly render?: (id: string, source: string) => Promise<{ readonly svg: string }>;
};
type MermaidLoader = () => Promise<MermaidModule>;

const defaultLinkProtocols: readonly string[] = ["http:", "https:", "mailto:"];

interface MarkdownProps {
  readonly content: string;
  readonly basePath?: string | undefined;
  readonly onOpenPath?: ((path: string, fragment: string | undefined) => void) | undefined;
  readonly loadImage?: LoadImageFn | undefined;
  readonly linkProtocols?: readonly string[] | undefined;
  readonly externalImages?: "allow" | "block" | undefined;
  readonly headingStart?: HeadingStart | undefined;
  readonly leadingTitle?: "hide" | "show" | undefined;
  readonly anchors?: boolean | undefined;
  readonly frontmatter?: "show" | "strip" | undefined;
  readonly width?: "full" | "prose" | undefined;
  readonly diagrams?: MermaidLoader | undefined;
  readonly className?: string | undefined;
}

function resolveRelative(basePath: string | undefined, href: string): string {
  if (href.startsWith("/")) {
    return href.slice(1);
  }
  const baseDir = basePath?.includes("/") ? basePath.slice(0, basePath.lastIndexOf("/") + 1) : "";
  const parts = `${baseDir}${href}`.split("/");
  const out: string[] = [];
  for (const part of parts) {
    if (part === "" || part === ".") {
      continue;
    }
    if (part === "..") {
      out.pop();
    } else {
      out.push(part);
    }
  }
  return out.join("/");
}

function renderHtml(
  content: string,
  options: {
    readonly headingStart: HeadingStart;
    readonly leadingTitle: "hide" | "show";
    readonly frontmatter: "show" | "strip";
    readonly linkProtocols: readonly string[];
  },
): string {
  const split = splitFrontmatter(content);
  let source = options.frontmatter === "strip" ? split.body : content;
  if (options.leadingTitle === "hide") {
    source = source.replace(/^\s*#\s+[^\n]+\r?\n?/u, "");
  }
  const shift = options.headingStart === "h1" ? 0 : options.headingStart === "h2" ? 1 : 2;
  const parser = new Marked({
    breaks: false,
    gfm: true,
    renderer: {
      code({ text, lang }) {
        const cleanLang = (lang ?? "").trim().toLowerCase();
        if (cleanLang === "mermaid") {
          const encoded = encodeURIComponent(text);
          return `<div data-mermaid="${encoded}"><pre class="overflow-x-auto rounded-md border border-edge bg-muted/40 p-3 font-mono text-xs">${text.replaceAll("<", "&lt;")}</pre></div>\n`;
        }
        const highlighted = highlightCode(text, cleanLang);
        const body = highlighted ?? text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
        return `<pre class="overflow-x-auto rounded-md border border-edge bg-muted/40 p-3 font-mono text-xs"><code>${body}</code></pre>\n`;
      },
      heading({ tokens, depth }) {
        const level = Math.min(6, depth + shift);
        const text = this.parser.parseInline(tokens);
        return `<h${String(level)}>${text}</h${String(level)}>\n`;
      },
    },
  });
  const raw = parser.parse(source, { async: false });
  const allowedPattern = new RegExp(
    `^(?:${options.linkProtocols.map((p) => p.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")).join("|")}|/|#|\\.\\.?/|[^:/?#]+(?:/|$))`,
    "iu",
  );
  return DOMPurify.sanitize(raw, {
    ADD_ATTR: ["data-mermaid"],
    ALLOWED_URI_REGEXP: allowedPattern,
  });
}

function Markdown({
  content,
  basePath,
  onOpenPath,
  loadImage,
  linkProtocols = defaultLinkProtocols,
  externalImages = "block",
  headingStart = "h2",
  leadingTitle = "show",
  frontmatter = "strip",
  width = "prose",
  diagrams,
  className,
}: MarkdownProps): ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const html = useMemo(
    () => renderHtml(content, { frontmatter, headingStart, leadingTitle, linkProtocols }),
    [content, frontmatter, headingStart, leadingTitle, linkProtocols],
  );

  useEffect(() => {
    const root = containerRef.current;
    if (root === null || html === "") {
      return undefined;
    }
    const controller = new AbortController();
    const urls: string[] = [];

    const onClick = (event: MouseEvent): void => {
      if (onOpenPath === undefined || !(event.target instanceof Element)) {
        return;
      }
      const anchor = event.target.closest("a");
      const href = anchor?.getAttribute("href");
      if (href === null || href === undefined || href === "" || href.startsWith("#")) {
        return;
      }
      if (/^[a-z][a-z0-9+.-]*:/iu.test(href)) {
        return;
      }
      event.preventDefault();
      const [rawPath = "", fragment] = href.split("#");
      onOpenPath(resolveRelative(basePath, rawPath), fragment);
    };
    root.addEventListener("click", onClick);

    if (externalImages === "block" || loadImage !== undefined) {
      for (const img of root.querySelectorAll("img")) {
        const src = img.getAttribute("src") ?? "";
        const isExternal = /^[a-z][a-z0-9+.-]*:/iu.test(src);
        if (isExternal && externalImages === "block") {
          img.replaceWith(document.createTextNode(img.alt || src));
        } else if (!isExternal && loadImage !== undefined && src !== "") {
          const resolved = resolveRelative(basePath, src);
          void loadImage(resolved, controller.signal)
            .then((blob) => {
              if (controller.signal.aborted) {
                return undefined;
              }
              const objectUrl = URL.createObjectURL(blob);
              urls.push(objectUrl);
              img.src = objectUrl;
              return undefined;
            })
            .catch(() => undefined);
        }
      }
    }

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
              nodes.map(async (node, index) => {
                const src = decodeURIComponent(node.dataset["mermaid"] ?? "");
                if (src === "" || controller.signal.aborted) {
                  return;
                }
                const { svg } = await renderFn(`basis-md-mermaid-${String(index)}`, src);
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
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [basePath, diagrams, externalImages, html, loadImage, onOpenPath]);

  return (
    <div
      ref={containerRef}
      data-slot="markdown"
      className={cn(
        "space-y-3 text-sm leading-relaxed text-foreground [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-edge [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mt-5 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:text-base [&_h3]:font-semibold [&_hr]:border-edge [&_ol]:list-decimal [&_ol]:pl-5 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:w-full [&_table]:border-collapse [&_table]:text-xs [&_td]:border [&_td]:border-edge [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-edge [&_th]:bg-muted/50 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th]:font-medium [&_ul]:list-disc [&_ul]:pl-5",
        width === "prose" && "max-w-prose",
        className,
      )}
      // Sanitized by DOMPurify in renderHtml.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export { Markdown };
export type { HeadingStart, LoadImageFn, MarkdownProps, MermaidLoader };
