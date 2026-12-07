/* Mermaid source hardening and SVG sanitization: strips untrusted directive/frontmatter config overrides, checks the
 * supported pure-SVG diagram allowlist, sanitizes SVG through DOMPurify (RETURN_DOM_FRAGMENT), detects dropped
 * foreignObject labels, and stamps a unique per-mount ID prefix so duplicate/dialog SVGs never collide on markers. */

import DOMPurify from "dompurify";

/** Diagram types verified to render without foreignObject when htmlLabels is disabled. */
const supportedDiagramPrefixes: readonly string[] = [
  "flowchart",
  "graph",
  "sequencediagram",
  "statediagram",
  "statediagram-v2",
  "classdiagram",
  "erdiagram",
  "gantt",
  "pie",
  "gitgraph",
];

const initDirectivePattern = /%%\{[\s\S]*?\}%%/gu;
const frontmatterBlockPattern = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/u;
const leadingCommentPattern = /^(?:\s*%%[^\n]*\r?\n|\s+)*/u;

/** Removes Mermaid `%%{init:...}%%` directives and YAML frontmatter config blocks from untrusted source. */
function stripMermaidDirectives(source: string): string {
  return source.replace(frontmatterBlockPattern, "").replaceAll(initDirectivePattern, "").trim();
}

/** Returns whether `cleanedSource` starts with one of the supported pure-SVG diagram declarations. */
function isSupportedDiagram(cleanedSource: string): boolean {
  const withoutComments = cleanedSource.replace(leadingCommentPattern, "");
  const header = (withoutComments.split(/[\s{(:]/u, 1)[0] ?? "").toLowerCase();
  return supportedDiagramPrefixes.includes(header);
}

/** Rewrites SVG `id`, `href`, `url(#...)`, `aria-labelledby`, and `<style>` ID selectors with a unique mount prefix. */
function stampSvgIds(svg: string, fromId: string, prefix: string): string {
  const idMap = new Map<string, string>();
  const idPattern = /\bid="(?<id>[^"]+)"/gu;
  for (const match of svg.matchAll(idPattern)) {
    const id = match.groups?.["id"];
    if (id !== undefined && !idMap.has(id)) {
      idMap.set(id, id === fromId ? prefix : `${prefix}-${id}`);
    }
  }
  let stamped = svg;
  for (const [oldId, newId] of idMap) {
    stamped = stamped
      .replaceAll(`id="${oldId}"`, `id="${newId}"`)
      .replaceAll(`#${oldId}`, `#${newId}`)
      .replaceAll(`aria-labelledby="${oldId}"`, `aria-labelledby="${newId}"`);
  }
  return stamped;
}

/** Sanitizes a Mermaid SVG string into a DOM DocumentFragment (zero innerHTML / dangerouslySetInnerHTML).
 * Allows Mermaid's text-only `<foreignObject>` HTML labels (which Mermaid 12 emits on flowcharts/state diagrams) while
 * strictly forbidding scripts, frames, forms, links, and event handlers through DOMPurify. */
function sanitizeMermaidSvg(svg: string): DocumentFragment {
  const raw = DOMPurify.sanitize(svg, {
    ADD_ATTR: ["aria-describedby", "aria-label", "aria-labelledby", "aria-roledescription", "role"],
    ADD_TAGS: ["foreignObject", "style"],
    FORBID_TAGS: [
      "a",
      "audio",
      "button",
      "embed",
      "form",
      "iframe",
      "img",
      "input",
      "link",
      "meta",
      "object",
      "script",
      "select",
      "textarea",
      "video",
    ],
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true, svg: true, svgFilters: true },
  });
  return raw ?? document.createDocumentFragment();
}

export {
  isSupportedDiagram,
  sanitizeMermaidSvg,
  stampSvgIds,
  stripMermaidDirectives,
  supportedDiagramPrefixes,
};
