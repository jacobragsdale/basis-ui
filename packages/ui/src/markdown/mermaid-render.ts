/* Serialized Mermaid rendering queue, hardened config, theme palette resolution, and byte-bounded SVG template cache. */

import type { Mode } from "#theme/inputs.ts";
import { themeNames } from "#theme/theme-names.ts";
import { sleep } from "#utils/index.ts";

import { createByteCache } from "./lru.ts";
import { mermaidPalettes } from "./mermaid-palettes.ts";
import type { MermaidPalette } from "./mermaid-palettes.ts";

const maxMermaidTextSize = 24_000;
const maxMermaidEdges = 250;
const diagramCacheEntries = 16;
const diagramCacheBytes = 2_000_000;
const svgWeightFactor = 2;

/** Minimal structural type of Mermaid's default export accepted from `diagrams={() => import("mermaid")}`. */
interface MermaidApi {
  readonly initialize: (config: Record<string, unknown>) => void;
  readonly parse: (
    text: string,
    options?: { readonly suppressErrors?: boolean },
  ) => Promise<unknown>;
  readonly render: (id: string, text: string) => Promise<{ readonly svg: string }>;
}

/** Dynamic loader returning Mermaid's module (e.g. `() => import("mermaid")`). */
type MermaidLoader = () => Promise<unknown>;

interface CachedTemplate {
  readonly svg: string;
  readonly renderId: string;
}

const svgCache = createByteCache<CachedTemplate>({
  maxBytes: diagramCacheBytes,
  maxEntries: diagramCacheEntries,
});

let renderChain: Promise<void> = Promise.resolve();
let renderSeq = 0;

/** Serializes Mermaid renders with micro-yields so multiple diagrams never block a frame together. */
async function enqueueRender<TResult>(task: () => Promise<TResult>): Promise<TResult> {
  const next = renderChain.then(async () => {
    await sleep(0);
    return task();
  });
  const advance = async (): Promise<void> => {
    try {
      await next;
    } catch {
      // Errors propagate to the caller via `next`; keep the queue alive.
    }
  };
  renderChain = advance();
  return next;
}

/** Whether the runtime can measure SVG text (false in happy-dom, which stubs getBBox with zeros). */
function supportsSvgLayout(): boolean {
  if (typeof navigator !== "undefined" && navigator.userAgent.includes("HappyDOM")) {
    return false;
  }
  return (
    typeof SVGSVGElement !== "undefined" && typeof SVGSVGElement.prototype.getBBox === "function"
  );
}

/** The theme at `:root`, whose palette a page without `data-theme`, or with a theme no longer shipped, takes. */
const [defaultThemeName] = themeNames;

/** Resolves the theme name and mode governing `element` (supports scoped `[data-theme]` wrappers and `.dark`). */
function themeKeyOf(element: HTMLElement | null): { readonly theme: string; readonly mode: Mode } {
  const themed = element?.closest<HTMLElement>("[data-theme]");
  const theme = themed?.dataset["theme"] ?? defaultThemeName;
  const isDark =
    element?.closest(".dark") !== null || document.documentElement.classList.contains("dark");
  return { mode: isDark ? "dark" : "light", theme };
}

/** Resolves the build-time hex palette for `(theme, mode)`: the default theme's for a name no theme ships, such as a
 * removed theme's or the studio's. */
function paletteFor(theme: string, mode: Mode): MermaidPalette {
  const byTheme = mermaidPalettes[theme] ?? mermaidPalettes[defaultThemeName];
  if (byTheme === undefined) {
    throw new Error("Missing default Mermaid palette.");
  }
  return byTheme[mode];
}

/** Type guard verifying an object satisfies the minimal Mermaid API surface. */
function isMermaidApi(value: unknown): value is MermaidApi {
  return (
    typeof value === "object" &&
    value !== null &&
    "initialize" in value &&
    typeof value.initialize === "function" &&
    "parse" in value &&
    typeof value.parse === "function" &&
    "render" in value &&
    typeof value.render === "function"
  );
}

/** Extracts the Mermaid API from a dynamic `import("mermaid")` result. */
function unwrapMermaid(mod: unknown): MermaidApi | undefined {
  if (typeof mod === "object" && mod !== null && "default" in mod && isMermaidApi(mod.default)) {
    return mod.default;
  }
  return isMermaidApi(mod) ? mod : undefined;
}

/** Builds Mermaid's hardened configuration for `palette` (locked via `secure`, `htmlLabels: false`). */
function mermaidConfig(palette: MermaidPalette, mode: Mode): Record<string, unknown> {
  return {
    class: { htmlLabels: false },
    flowchart: { htmlLabels: false },
    fontFamily: palette.fontFamily,
    htmlLabels: false,
    maxEdges: maxMermaidEdges,
    maxTextSize: maxMermaidTextSize,
    secure: [
      "secure",
      "securityLevel",
      "startOnLoad",
      "maxTextSize",
      "maxEdges",
      "theme",
      "themeVariables",
      "themeCSS",
      "fontFamily",
      "htmlLabels",
      "flowchart",
      "class",
      "state",
      "look",
    ],
    securityLevel: "strict",
    startOnLoad: false,
    state: { htmlLabels: false },
    suppressErrorRendering: true,
    theme: "base",
    themeVariables: {
      background: palette.background,
      clusterBorder: palette.primaryRule,
      darkMode: mode === "dark",
      edgeLabelBackground: palette.card,
      fontFamily: palette.fontFamily,
      lineColor: palette.mutedForeground,
      mainBkg: palette.card,
      nodeBorder: palette.border,
      primaryBorderColor: palette.primaryRule,
      primaryColor: palette.muted,
      primaryTextColor: palette.foreground,
      secondaryColor: palette.muted,
      tertiaryColor: palette.card,
      textColor: palette.foreground,
    },
  };
}

/** Removes any orphaned temporary node Mermaid leaves in `document.body` after a render error. */
function cleanupMermaidErrorNode(id: string): void {
  document.querySelector(`#d${id}`)?.remove();
  document.querySelector(`#${id}`)?.remove();
}

/** Runs `api.render` with cleanup on failure. */
async function renderWithCleanup(api: MermaidApi, cleaned: string): Promise<CachedTemplate> {
  renderSeq += 1;
  const renderId = `basis-mmd-${String(renderSeq)}`;
  try {
    const { svg } = await api.render(renderId, cleaned);
    return { renderId, svg };
  } catch (error) {
    cleanupMermaidErrorNode(renderId);
    throw error;
  }
}

/** Runs one uncached Mermaid parse + render call. */
async function executeRender(options: {
  readonly loader: MermaidLoader;
  readonly cleaned: string;
  readonly theme: string;
  readonly mode: Mode;
}): Promise<CachedTemplate> {
  const api = unwrapMermaid(await options.loader());
  if (api === undefined) {
    throw new TypeError("Mermaid loader did not return a Mermaid module.");
  }
  await document.fonts?.ready;
  api.initialize(mermaidConfig(paletteFor(options.theme, options.mode), options.mode));
  await api.parse(options.cleaned);
  return renderWithCleanup(api, options.cleaned);
}

/** Renders a diagram through Mermaid, caching the raw SVG template keyed by `(source, theme, mode)`. */
async function renderMermaidTemplate(options: {
  readonly loader: MermaidLoader;
  readonly cleaned: string;
  readonly theme: string;
  readonly mode: Mode;
}): Promise<CachedTemplate> {
  const key = `${options.theme}:${options.mode}\u0000${options.cleaned}`;
  const cached = svgCache.get(key);
  if (cached !== undefined) {
    return cached;
  }
  return enqueueRender(async () => {
    const afterWait = svgCache.get(key);
    if (afterWait !== undefined) {
      return afterWait;
    }
    const result = await executeRender(options);
    svgCache.set(key, result, result.svg.length * svgWeightFactor);
    return result;
  });
}

export { renderMermaidTemplate, supportsSvgLayout, themeKeyOf };
export type { CachedTemplate, MermaidApi, MermaidLoader };
