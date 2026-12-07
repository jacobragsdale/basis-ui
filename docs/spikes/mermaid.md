# Mermaid 12.4.1 spike

Verified on 2026-12-07 with `mermaid@12.4.1`, `dompurify@3.5.1`, and Playwright Chromium via `packages/gallery/src/markdown-mermaid.test.tsx`.

## Findings

1. **SVG & `<foreignObject>` output.**
   - `sequenceDiagram` renders pure SVG text with zero `<foreignObject>` elements.
   - `flowchart` and `stateDiagram-v2` emit `<foreignObject>` HTML label wrappers in `mermaid@12.4.1` even when `htmlLabels: false`, `flowchart.htmlLabels: false`, and `state.htmlLabels: false` are set.
   - Sanitization therefore runs every rendered SVG through `DOMPurify.sanitize(svg, { USE_PROFILES: { html: true, svg: true, svgFilters: true }, ADD_TAGS: ["foreignObject", "style"], FORBID_TAGS: ["a", "audio", "button", "embed", "form", "iframe", "img", "input", "link", "meta", "object", "script", "select", "textarea", "video"], RETURN_DOM_FRAGMENT: true })` and mounts the resulting `DocumentFragment` with `Element.replaceChildren()` (zero `innerHTML` / `dangerouslySetInnerHTML`).
2. **Untrusted directive stripping and config locking.**
   - `stripMermaidDirectives` removes `%%{init:...}%%` directives and YAML frontmatter blocks before `mermaid.parse()` / `mermaid.render()`.
   - `mermaid.initialize()` locks `securityLevel: "strict"`, `startOnLoad: false`, `maxTextSize: 24_000`, `maxEdges: 250`, and `secure: [...]` so user diagram source cannot override theme, CSS, security level, or limits.
   - Tested in Chromium with an embedded `%%{init: {"theme": "forest", "flowchart": {"htmlLabels": true}}}%%` directive on a `stateDiagram-v2` block: stripped cleanly and rendered in the active `@basis/ui` theme palette.
3. **Theme integration.**
   - Mermaid's `themeVariables` parser requires hex colors, not OKLCH CSS variables.
   - `packages/ui/src/theme/mermaid-palettes.ts` derives build-time sRGB `#rrggbb` palettes from each theme's OKLCH ramps into `packages/ui/src/markdown/mermaid-palettes.ts` (`default`, `desk`, `high-contrast`, light and dark modes).
   - `MermaidBlock` subscribes to `themeChangeEvent` and re-renders cached templates cleanly when the user switches theme or mode.
4. **CSP compatibility.**
   - Mermaid emits an inline `<style>` element inside the rendered SVG; host apps serving Mermaid diagrams must include `style-src 'self' 'unsafe-inline'` in CSP (keeping `script-src 'self'` strict with zero `unsafe-eval`).
5. **Test & performance behavior.**
   - `happy-dom` stubs `SVGSVGElement.prototype.getBBox` with zeros; `supportsSvgLayout()` detects `HappyDOM` in `navigator.userAgent` and falls back to `CodeView` so Node DOM unit tests stay deterministic without loading Mermaid.
   - In Chromium, 3 diagrams (`flowchart LR`, `sequenceDiagram`, `stateDiagram-v2`) plus an invalid syntax fallback and `CodeView` rendered, toggled Diagram/Source, opened/closed the Expand Dialog, and passed `axe-core` with 0 violations in ~1.2s total.
   - Viewport gating (`IntersectionObserver` with `200px` `rootMargin` / `scrollMargin`), serialized micro-yielded rendering (`sleep(0)` between renders), a 16 kB auto-render click gate, and a 16-entry / 2 MB LRU SVG cache keep offscreen diagrams and theme switches cheap on CPU-drawn Citrix desktops.
   - `mermaid` stays an app-side opt-in dependency (`diagrams={() => import("mermaid")}`): `@basis/consumer`'s initial bundle grew by 0 bytes (178.84 kB gz JS, 27.76 kB gz CSS).
