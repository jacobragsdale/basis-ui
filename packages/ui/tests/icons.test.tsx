/* The icons @basis/ui re-exports from lucide-react: each renders lucide's SVG, under each name lucide gives it, and the
 * stylesheet thins its stroke. */

import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vite-plus/test";

import {
  AlertTriangleIcon,
  CheckIcon,
  CircleAlertIcon,
  CircleExclamationPointIcon,
  EllipsisIcon,
  Loader2Icon,
  LoaderCircleIcon,
  MoreHorizontalIcon,
  Trash2Icon,
  TrashIcon,
  TriangleAlertIcon,
  TriangleExclamationPointIcon,
} from "#index.ts";
import type { IconProps } from "#index.ts";

/* It imports the whole library's source, which a busy CI runner can make take many seconds: a minute holds there,
 * where Vitest's 5 s did not, and a test that hangs still fails. */
vi.setConfig({ testTimeout: 60_000 });

// The attributes lucide-react gives every icon, in its order, then `aria-hidden` for an unnamed one.
const svgOpening =
  /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide [^"]+" aria-hidden="true">/u;

/** Every `*Icon` export of the package's root, by name. */
async function exportedIcons(): Promise<[string, typeof CheckIcon][]> {
  const exports = await import("#index.ts");
  return Object.entries(exports).filter((entry): entry is [string, typeof CheckIcon] =>
    entry[0].endsWith("Icon"),
  );
}

describe("the icons", () => {
  test("each is lucide's SVG around at least one of its shapes", async () => {
    const icons = await exportedIcons();
    expect(icons.length).toBeGreaterThan(50);
    for (const [name, Glyph] of icons) {
      const markup = renderToStaticMarkup(<Glyph />);
      expect(markup, name).toMatch(svgOpening);
      expect(markup, name).toMatch(/<(?<shape>path|circle|rect|line) [^>]+><\/\k<shape>>/u);
      expect(markup.endsWith("</svg>"), name).toBe(true);
    }
  });

  test("an icon draws lucide's shapes", () => {
    expect(renderToStaticMarkup(<CheckIcon />)).toContain(
      '<path d="M20 6 9 17l-5-5"></path></svg>',
    );
  });

  test("the stylesheet thins lucide's stroke in the base layer, which a stroke class overrides", () => {
    const styles = readFileSync(new URL("../src/styles/styles.css", import.meta.url), "utf8");
    expect(styles).toMatch(/@layer base \{.*\.lucide \{\s+stroke-width: 1\.75;/su);
  });

  test("each older lucide name is the icon under its current name", () => {
    expect(TriangleAlertIcon).toBe(TriangleExclamationPointIcon);
    expect(AlertTriangleIcon).toBe(TriangleExclamationPointIcon);
    expect(CircleAlertIcon).toBe(CircleExclamationPointIcon);
    expect(MoreHorizontalIcon).toBe(EllipsisIcon);
    expect(Loader2Icon).toBe(LoaderCircleIcon);
    expect(Trash2Icon).toBe(TrashIcon);
  });

  test("passes its props to the SVG, after lucide's attributes", () => {
    const markup = renderToStaticMarkup(
      <CheckIcon className="size-3" data-icon="inline-start" width={16} />,
    );
    expect(markup).toContain('width="16"');
    expect(markup).toMatch(/class="lucide [^"]*size-3"/u);
    expect(markup).toContain('data-icon="inline-start"');
  });

  const names: readonly (readonly [string, IconProps])[] = [
    ["aria-label", { "aria-label": "Done" }],
    ["role", { role: "img" }],
  ];

  test.each(names)(
    "is hidden from assistive technology unless it is named, here by %s",
    (_prop, props) => {
      expect(renderToStaticMarkup(<CheckIcon {...props} />)).not.toContain("aria-hidden");
    },
  );
});
