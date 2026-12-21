/* Markdown: read-only GitHub-flavoured Markdown in Ink's type and colours. `render-html.ts` makes its HTML safe. */

import { cn } from "cn";
import { useEffect, useEffectEvent, useId, useMemo, useRef } from "react";
import type { ReactElement } from "react";

import { syntaxColors } from "./code-view.tsx";
import {
  idPrefix,
  isExternal,
  renderHtml,
  resolveRelative,
  sanitizeDiagram,
} from "./render-html.ts";
import type { HeadingStart } from "./render-html.ts";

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
  /** The document's own path, which relative links and images start from, such as `docs/README.md`. */
  readonly basePath?: string | undefined;
  /** Opens a relative link, with its path from the root and what follows its `#`. */
  readonly onOpenPath?: ((path: string, fragment: string | undefined) => void) | undefined;
  /** Loads a relative image by its path from the root. Without it, the browser asks the page's own origin. */
  readonly loadImage?: LoadImageFn | undefined;
  readonly linkProtocols?: readonly string[] | undefined;
  /** Whether images from other sites load. When blocked, the default, no request is sent and the image's `alt` text
   * shows in its place. */
  readonly externalImages?: "allow" | "block" | undefined;
  readonly headingStart?: HeadingStart | undefined;
  readonly leadingTitle?: "hide" | "show" | undefined;
  readonly frontmatter?: "show" | "strip" | undefined;
  readonly width?: "full" | "prose" | undefined;
  /** Draws `mermaid` code blocks: `async () => import("mermaid")`. While outside images are blocked, a diagram that
   * holds a web address stays as its source. */
  readonly diagrams?: MermaidLoader | undefined;
  readonly className?: string | undefined;
}

/** Copies a code block, and says so on its button for a moment. */
async function copyCode(button: HTMLButtonElement): Promise<void> {
  const code = button.closest("[data-code-block]")?.querySelector("code")?.textContent ?? "";
  try {
    await navigator.clipboard.writeText(code);
    button.textContent = "Copied";
  } catch {
    button.textContent = "Not copied";
  }
  setTimeout(() => {
    button.textContent = "Copy";
  }, 1200);
}

/** The element of the document that `#fragment` names. */
function fragmentTarget(root: HTMLElement, fragment: string): Element | null {
  let name = fragment;
  try {
    name = decodeURIComponent(fragment);
  } catch {
    // A stray % is part of the name.
  }
  const id = CSS.escape(`${idPrefix}${name}`);
  return root.querySelector(`[id="${id}"], a[name="${id}"]`);
}

/** Shows each image the app loads itself, until `signal` aborts. */
function showImages(root: HTMLElement, loadImage: LoadImageFn, signal: AbortSignal): void {
  for (const image of root.querySelectorAll<HTMLImageElement>("img[data-image-path]")) {
    void loadImage(image.dataset["imagePath"] ?? "", signal)
      .then((blob) => {
        if (!signal.aborted) {
          const url = URL.createObjectURL(blob);
          signal.addEventListener("abort", () => {
            URL.revokeObjectURL(url);
          });
          image.src = url;
        }
        return undefined;
      })
      .catch(() => undefined);
  }
}

/** Whether a diagram names an address, which drawing it could load. Browsers ignore spaces in one, and CSS and YAML
 * write any character after a backslash; `\n` is only Mermaid's line break. */
function namesAddress(diagram: string): boolean {
  return /\/\/|\\(?!n)|https?:/iu.test(diagram.replaceAll(/\s/gu, ""));
}

/** Draws each Mermaid diagram, until `signal` aborts. A diagram that fails, or that could load an outside image while
 * those are blocked, stays as its source. */
async function drawDiagrams(
  root: HTMLElement,
  id: string,
  diagrams: MermaidLoader,
  externalImages: "allow" | "block",
  signal: AbortSignal,
): Promise<void> {
  const frames = [...root.querySelectorAll<HTMLElement>("[data-mermaid]")];
  if (frames.length === 0) {
    return;
  }
  const loaded = await diagrams();
  const mermaid = loaded.default ?? loaded;
  mermaid.initialize?.({
    // Labels as SVG text: the sanitizer drops the HTML that Mermaid otherwise draws them with.
    htmlLabels: false,
    // Mermaid's own list, then what would let a diagram bring its own HTML or CSS.
    secure: [
      "secure",
      "securityLevel",
      "startOnLoad",
      "maxTextSize",
      "suppressErrorRendering",
      "maxEdges",
      "htmlLabels",
      "themeCSS",
      "themeVariables",
      "fontFamily",
    ],
    securityLevel: "strict",
    startOnLoad: false,
    suppressErrorRendering: true,
    theme: document.documentElement.classList.contains("dark") ? "dark" : "default",
  });
  const blocked = (text: string): boolean => externalImages === "block" && namesAddress(text);
  await Promise.allSettled(
    frames.map(async (frame, index) => {
      const source = frame.dataset["mermaid"] ?? "";
      if (signal.aborted || blocked(source)) {
        return;
      }
      const drawn = await mermaid.render?.(`${id}-${String(index)}`, source);
      const svg = sanitizeDiagram(drawn?.svg ?? "");
      // A diagram can spell an address in character codes, which are plain by now. A namespace is not loaded.
      if (
        svg !== "" &&
        !signal.aborted &&
        !blocked(svg.replaceAll(/ xmlns(?::\w+)?="[^"]*"/gu, ""))
      ) {
        frame.innerHTML = svg;
      }
    }),
  );
}

const markdownStyles = cn(
  "flow-root space-y-3 text-sm leading-relaxed wrap-break-word text-foreground",
  "[&_a]:text-primary [&_a]:underline [&_img]:inline",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-edge [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
  "[&_blockquote[data-callout]]:rounded-r-md [&_blockquote[data-callout]]:py-2 [&_blockquote[data-callout]]:text-foreground",
  "[&_blockquote[data-callout='note']]:border-info [&_blockquote[data-callout='note']]:bg-info-subtle",
  "[&_blockquote[data-callout='tip']]:border-success [&_blockquote[data-callout='tip']]:bg-success-subtle",
  "[&_blockquote[data-callout='important']]:border-primary [&_blockquote[data-callout='important']]:bg-selection",
  "[&_blockquote[data-callout='warning']]:border-warning [&_blockquote[data-callout='warning']]:bg-warning-subtle",
  "[&_blockquote[data-callout='caution']]:border-destructive [&_blockquote[data-callout='caution']]:bg-destructive-subtle",
  "[&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs",
  "[&_pre]:overflow-x-auto [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_kbd]:rounded-sm [&_kbd]:border [&_kbd]:border-border [&_kbd]:bg-muted [&_kbd]:px-1 [&_kbd]:font-mono [&_kbd]:text-xs",
  "[&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mt-5 [&_h2]:text-lg [&_h2]:font-semibold",
  "[&_h3]:mt-4 [&_h3]:text-base [&_h3]:font-semibold [&_h4]:font-semibold",
  "[&_hr]:border-edge [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5",
  "[&_li:has(>input,>p>input)]:list-none [&_li_input]:mr-2 [&_li_input]:align-middle [&_li_input]:accent-primary",
  "[&_table]:w-full [&_table]:border-collapse [&_table]:text-xs",
  "[&_td]:border [&_td]:border-edge [&_td]:px-2 [&_td]:py-1",
  "[&_th]:border [&_th]:border-edge [&_th]:bg-muted/50 [&_th]:px-2 [&_th]:py-1 [&_th]:font-medium [&_th:not([align])]:text-left",
  syntaxColors,
);

/** GitHub-flavoured Markdown, safe to show even when a stranger wrote it: no styles, forms, media or embeds.
 *
 * @use For a README, a note or a runbook the user reads. For one the user edits, MarkdownEditor from
 * `@basis/ui/editor`.
 * @see CodeView, splitFrontmatter
 *
 * @example
 * ```tsx
 * import { Markdown } from "@basis/ui/markdown";
 *
 * <Markdown content={"## Close\n\nMarks are due at 16:30."} />;
 * ```
 */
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
  const diagramId = `mermaid${useId()}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const loadsImages = loadImage !== undefined;
  const drawsDiagrams = diagrams !== undefined;
  const html = useMemo(
    () =>
      renderHtml(content, {
        basePath,
        externalImages,
        frontmatter,
        headingStart,
        leadingTitle,
        linkProtocols,
        loadsImages,
      }),
    [
      basePath,
      content,
      externalImages,
      frontmatter,
      headingStart,
      leadingTitle,
      linkProtocols,
      loadsImages,
    ],
  );

  const onClick = useEffectEvent((root: HTMLElement, event: MouseEvent): void => {
    if (!(event.target instanceof Element)) {
      return;
    }
    const copyButton = event.target.closest<HTMLButtonElement>("[data-copy-code]");
    if (copyButton !== null) {
      void copyCode(copyButton);
      return;
    }
    const href = event.target.closest("a")?.getAttribute("href") ?? "";
    if (href.startsWith("#")) {
      const target = fragmentTarget(root, href.slice(1));
      if (target !== null) {
        event.preventDefault();
        target.scrollIntoView();
      }
    } else if (onOpenPath !== undefined && href !== "" && !isExternal(href)) {
      event.preventDefault();
      const [path = "", fragment] = href.split("#");
      onOpenPath(resolveRelative(basePath, path), fragment);
    }
  });
  const show = useEffectEvent((root: HTMLElement, signal: AbortSignal): void => {
    if (loadImage !== undefined) {
      showImages(root, loadImage, signal);
    }
  });
  const draw = useEffectEvent(
    (root: HTMLElement, images: "allow" | "block", signal: AbortSignal): void => {
      if (diagrams !== undefined) {
        drawDiagrams(root, diagramId, diagrams, images, signal).catch(() => undefined);
      }
    },
  );

  // The callbacks are read when they are called, so a new function on each render does not load everything again.
  useEffect(() => {
    const root = containerRef.current;
    if (root === null || html === "") {
      return undefined;
    }
    const controller = new AbortController();
    const { signal } = controller;
    root.addEventListener(
      "click",
      (event) => {
        onClick(root, event);
      },
      { signal },
    );
    if (loadsImages) {
      show(root, signal);
    }
    if (drawsDiagrams) {
      draw(root, externalImages, signal);
    }
    return () => {
      controller.abort();
    };
  }, [drawsDiagrams, externalImages, html, loadsImages]);

  return (
    <div
      ref={containerRef}
      data-slot="markdown"
      className={cn(markdownStyles, width === "prose" && "max-w-prose", className)}
      // renderHtml makes it safe.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export { Markdown };
export type { HeadingStart, LoadImageFn, MarkdownProps, MermaidLoader };
