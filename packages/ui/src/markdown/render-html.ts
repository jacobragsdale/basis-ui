/* Markdown to HTML that a page can show even when a stranger wrote it. marked parses it, then DOMPurify keeps the tags
 * and attributes a GitHub README needs and drops the rest: styles, forms, media, and every class and data attribute the
 * page's own CSS or scripts could act on. What this module adds goes in after that, in a document that is not on the
 * page, so nothing loads before the page shows the result. */

import DOMPurify from "dompurify";
import { Marked } from "marked";
import type { Token } from "marked";

import { highlightCode } from "./code-view.tsx";
import { splitFrontmatter } from "./frontmatter.ts";

type HeadingStart = "h1" | "h2" | "h3";

interface RenderOptions {
  readonly basePath: string | undefined;
  readonly externalImages: "allow" | "block";
  readonly frontmatter: "show" | "strip";
  readonly headingStart: HeadingStart;
  readonly leadingTitle: "hide" | "show";
  readonly linkProtocols: readonly string[];
  /** Whether the page loads relative images itself: each has a `data-image-path` in place of its `src`. */
  readonly loadsImages: boolean;
}

/** What every id and name in the document starts with, so that none stands in for a global of the page. It is the
 * prefix DOMPurify's `SANITIZE_NAMED_PROPS` adds. */
const idPrefix = "user-content-";

/** An instance of its own, so that an app's hooks or configuration on the shared one cannot loosen it. */
const purifier = DOMPurify();

const allowedTags =
  "a abbr b blockquote br caption code dd del details div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img input ins kbd li mark ol p pre q s samp section small span strike strong sub summary sup table tbody td tfoot th thead tr u ul var".split(
    " ",
  );
const allowedAttributes =
  "align alt checked class colspan height href id name open rowspan src start title type valign width".split(
    " ",
  );

/** Whether an address names another origin, or names this one in full. */
function isExternal(address: string): boolean {
  const base = "https://page.invalid";
  return (
    URL.canParse(address) || !URL.canParse(address, base) || new URL(address, base).origin !== base
  );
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

/** The document's HTML, not yet safe: GitHub-flavoured Markdown, with footnotes numbered as the text cites them. */
function parseMarkdown(source: string, headingShift: number): string {
  const footnotes = new Map<string, Token[]>();
  const cited: string[] = [];
  const marked = new Marked({
    extensions: [
      {
        level: "block",
        name: "footnote",
        renderer: () => "",
        tokenizer(rest) {
          // The text runs to the next footnote or a blank line, and past a blank line to a line that is indented.
          const [raw = "", label = "", text = ""] =
            /^\[\^([^\]\s]+)\]:((?:[^\n]+|\n(?![ \t]*(?:\n|$)|\[\^)|\n(?:[ \t]*\n)*(?: {2,}|\t)(?=\S))+)/u.exec(
              rest,
            ) ?? [];
          if (raw === "") {
            return undefined;
          }
          footnotes.set(label, this.lexer.blockTokens(text.replaceAll(/^(?: {1,4}|\t)/gmu, "")));
          return { raw, type: "footnote" };
        },
      },
      {
        level: "inline",
        name: "footnoteReference",
        renderer(token) {
          const label = String(token["label"]);
          const first = !cited.includes(label);
          if (first) {
            cited.push(label);
          }
          const number = String(cited.indexOf(label) + 1);
          const id = first ? ` id="footnote-reference-${number}"` : "";
          return `<sup><a href="#footnote-${number}"${id}>${number}</a></sup>`;
        },
        start: (rest) => rest.indexOf("[^"),
        tokenizer(rest) {
          const [raw = "", label = ""] = /^\[\^([^\]\s]+)\]/u.exec(rest) ?? [];
          return footnotes.has(label) ? { label, raw, type: "footnoteReference" } : undefined;
        },
      },
    ],
    gfm: true,
    renderer: {
      code({ text, lang }) {
        const language = /^[\w+#.-]+/u.exec(lang ?? "")?.[0].toLowerCase() ?? "";
        const body =
          highlightCode(text, language) ?? text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
        return `<pre><code class="language-${language}">${body}</code></pre>\n`;
      },
      heading({ tokens, depth }) {
        const level = String(Math.min(6, depth + headingShift));
        return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
      },
    },
  });
  const body = marked.parse(source, { async: false });
  const notes: string[] = [];
  // A footnote can cite another, which this loop then reaches.
  for (const label of cited) {
    const number = String(notes.length + 1);
    const back = ` <a href="#footnote-reference-${number}" title="Back to the text">↩</a>`;
    const text = marked.parser(footnotes.get(label) ?? []).trimEnd();
    const end = text.endsWith("</p>") ? "</p>" : "";
    notes.push(
      `<li id="footnote-${number}">${text.slice(0, text.length - end.length)}${back}${end}</li>`,
    );
  }
  return notes.length === 0 ? body : `${body}<section><hr><ol>${notes.join("")}</ol></section>`;
}

/** Keeps the highlighter's classes and a code block's language, and drops any other class. */
function filterClasses(body: HTMLElement): void {
  for (const element of body.querySelectorAll("[class]")) {
    const kept = [...element.classList].filter((name) => /^(?:hljs|language)-/u.test(name));
    element.setAttribute("class", kept.join(" "));
  }
}

/** Keeps the checkboxes of task lists, which no one can tick, and drops any other input. */
function limitInputs(body: HTMLElement): void {
  for (const input of body.querySelectorAll("input")) {
    if (input.type === "checkbox") {
      input.disabled = true;
      input.setAttribute("aria-label", input.checked ? "Completed task" : "Incomplete task");
    } else {
      input.remove();
    }
  }
}

/** Puts a blocked image's words, or else its address, in its place, and leaves the page the images it loads itself. */
function settleImages(
  body: HTMLElement,
  { basePath, externalImages, loadsImages }: RenderOptions,
): void {
  for (const image of body.querySelectorAll("img")) {
    const source = image.getAttribute("src") ?? "";
    if (isExternal(source)) {
      if (externalImages === "block") {
        image.replaceWith(image.alt === "" && !/^data:/iu.test(source) ? source : image.alt);
      }
    } else if (loadsImages && source !== "") {
      image.removeAttribute("src");
      image.dataset["imagePath"] = resolveRelative(basePath, source);
    }
  }
}

/** Names each heading as GitHub does, so that a table of contents' links find it. */
function nameHeadings(body: HTMLElement): void {
  const taken = new Map<string, number>();
  for (const heading of body.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
    const slug = heading.textContent
      .trim()
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
      .replaceAll(" ", "-");
    const before = taken.get(slug) ?? 0;
    taken.set(slug, before + 1);
    if (heading.id === "") {
      heading.id = `${idPrefix}${slug}${before === 0 ? "" : `-${String(before)}`}`;
    }
  }
}

/** Marks a quote that opens with `[!NOTE]` or another of GitHub's five alerts, and titles it. */
function markAlerts(body: HTMLElement): void {
  for (const quote of body.querySelectorAll("blockquote")) {
    const paragraph = quote.firstElementChild;
    const text = paragraph?.firstChild;
    if (!(text instanceof Text)) {
      continue;
    }
    const [mark = "", kind = ""] =
      /^\[!(note|tip|important|warning|caution)\][ \t]*(?:\n|$)/iu.exec(text.data) ?? [];
    if (kind === "") {
      continue;
    }
    text.data = text.data.slice(mark.length);
    if (paragraph?.textContent === "") {
      paragraph.remove();
    }
    const title = body.ownerDocument.createElement("strong");
    title.className = "mb-1 block text-xs font-semibold tracking-caps uppercase";
    title.textContent = kind.toLowerCase();
    quote.dataset["callout"] = kind.toLowerCase();
    quote.prepend(title);
  }
}

/** Gives each code block its language and a copy button, and each Mermaid diagram a place to be drawn. */
function frameCode(body: HTMLElement): void {
  for (const code of body.querySelectorAll("pre > code")) {
    const pre = code.parentElement;
    const language = /language-(\S+)/u.exec(code.className)?.[1] ?? "text";
    const frame = body.ownerDocument.createElement("div");
    pre?.replaceWith(frame);
    if (language === "mermaid") {
      frame.className = "overflow-x-auto rounded-md border border-edge bg-muted/40";
      frame.dataset["mermaid"] = code.textContent;
    } else {
      frame.className = "overflow-hidden rounded-md border border-edge bg-muted/40";
      frame.dataset["codeBlock"] = "";
      frame.innerHTML = `<div class="flex items-center justify-between gap-2 border-b border-edge px-3 py-1 text-2xs text-muted-foreground"><span class="font-mono"></span><button type="button" data-copy-code class="cursor-pointer rounded-sm px-1.5 py-0.5 font-medium hover:bg-secondary hover:text-foreground">Copy</button></div>`;
      frame.querySelector("span")?.append(language);
      frame.querySelector("button")?.setAttribute("aria-label", `Copy ${language} code`);
    }
    if (pre !== null) {
      frame.append(pre);
    }
  }
}

/** Renders Markdown to HTML that is safe to put in the page. */
function renderHtml(content: string, options: RenderOptions): string {
  let source = options.frontmatter === "strip" ? splitFrontmatter(content).body : content;
  if (options.leadingTitle === "hide") {
    source = source.replace(/^\s*#\s+[^\n]+\r?\n?/u, "");
  }
  const schemes = options.linkProtocols.map((name) =>
    name.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`),
  );
  const body = purifier.sanitize(
    parseMarkdown(source, ["h1", "h2", "h3"].indexOf(options.headingStart)),
    {
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      ALLOWED_ATTR: allowedAttributes,
      ALLOWED_TAGS: allowedTags,
      // One of the schemes, or no scheme.
      ALLOWED_URI_REGEXP: new RegExp(
        `^(?:${[...schemes, String.raw`(?![a-z][a-z\d+.-]*:)`].join("|")})`,
        "iu",
      ),
      RETURN_DOM: true,
      SANITIZE_NAMED_PROPS: true,
    },
  );
  if (!(body instanceof HTMLElement)) {
    return "";
  }
  filterClasses(body);
  limitInputs(body);
  settleImages(body, options);
  nameHeadings(body);
  markAlerts(body);
  frameCode(body);
  return body.innerHTML;
}

/** Makes the SVG that Mermaid drew safe to put in the page. */
function sanitizeDiagram(svg: string): string {
  return purifier.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } });
}

export { idPrefix, isExternal, renderHtml, resolveRelative, sanitizeDiagram };
export type { HeadingStart };
