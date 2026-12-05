/* The render matrix: every page renders in both modes and both densities, and every section shown alone as its
 * screenshot shows it, open, with no console error. A section is shown alone once, unless its markup on the page differs
 * between the modes and densities, as where it reads them in JavaScript: then in each. The mode and density are
 * otherwise the stylesheet's, which a render never reads. Each render is flushed with act, then waited on until the
 * section it shows is there, never for a fixed time. Written with @basis/ui/testing, so it runs in Chromium (`vp test`) and in a Node DOM
 * (`vp run @basis/gallery#test-node`), as an app's tests do. */

import "#styles.css";

import { applyPreferences } from "@basis/ui";
import type { Density, ResolvedMode } from "@basis/ui";
import { act, cleanup, render } from "@basis/ui/testing";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { Gallery } from "./gallery.tsx";
import { expectedErrors } from "./manifest.ts";
import { pages } from "./pages.ts";
import type { GalleryPage } from "./pages.ts";

const modes: readonly ResolvedMode[] = ["light", "dark"];
const densities: readonly Density[] = ["comfortable", "compact"];

/** What the page logged as an error while a test ran, but for the errors a section logs on purpose. */
let logged: string[] = [];

beforeEach(() => {
  logged = [];
  vi.spyOn(console, "error").mockImplementation((...parts: unknown[]) => {
    const text = parts.map(String).join(" ");
    if (!expectedErrors.some((expected) => expected.test(text))) {
      logged.push(text);
    }
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** `step` on each item in turn, each once the one before has finished: one page renders at a time. */
async function inTurn<TItem, TResult>(
  items: readonly TItem[],
  step: (item: TItem) => Promise<TResult>,
  done: readonly TResult[] = [],
): Promise<readonly TResult[]> {
  const item = items[done.length];
  if (item === undefined) {
    return done;
  }
  return inTurn(items, step, [...done, await step(item)]);
}

/** Runs the effects a render scheduled, and the updates they make, as React's act does. */
async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

interface View {
  readonly page: GalleryPage;
  readonly mode: ResolvedMode;
  readonly density: Density;
  /** The section shown alone, or `null` for the whole page. */
  readonly section?: string | null;
}

/** An element's markup without the ids React's `useId` makes, which differ from one render to the next. */
function markupOf(element: Element): string {
  return element.outerHTML.replaceAll(/(?:_r_|«r|:r)[\da-z]+(?:_|»|:)/gu, "id");
}

/** The sections a render shows: their ids, in order, and each one's markup by its id. */
interface Shown {
  readonly ids: readonly string[];
  readonly markup: ReadonlyMap<string, string>;
}

/** The sections in `container`'s document, once the one `section` names, or any for the whole page, is there. */
async function sectionsIn(container: HTMLElement, section: string | null): Promise<Shown> {
  const awaited = section === null ? "[data-shot]" : `[data-shot="${section}"]`;
  await vi.waitFor(() => {
    expect(container.ownerDocument.querySelector(awaited), awaited).not.toBeNull();
  });
  const elements = [...container.ownerDocument.querySelectorAll<HTMLElement>("[data-shot]")];
  const ids = elements.map((element) => element.dataset["shot"] ?? "");
  return {
    ids,
    markup: new Map(elements.map((element, index) => [ids[index] ?? "", markupOf(element)])),
  };
}

/** Renders a page in a mode and density, whole or with one section alone, and returns the sections it shows. */
async function shown({ page, mode, density, section = null }: View): Promise<Shown> {
  applyPreferences(
    document.documentElement,
    { density, mode, motion: "full", theme: "default" },
    false,
  );
  const query = new URLSearchParams({ density, mode, page: page.id });
  const { container } = render(
    <Gallery
      page={page}
      search={`?${query.toString()}`}
      mode={mode}
      density={density}
      theme="default"
      section={section}
    />,
  );
  await settle();
  const sections = await sectionsIn(container, section);
  cleanup();
  await settle();
  return sections;
}

const views = modes.flatMap((mode) => densities.map((density) => ({ density, mode })));

describe.each(pages)("$title", (page) => {
  // One test renders the page four times and each of its sections at least once, some dozens of renders.
  test(
    "renders in each mode and density, and each section alone, with no console error",
    {
      timeout: 120_000,
    },
    async () => {
      const onPage = await inTurn(views, async (view) => shown({ ...view, page }));
      const [first = { ids: [], markup: new Map<string, string>() }] = onPage;
      const sections = first.ids;
      expect(sections.length, "the page's sections").toBeGreaterThan(0);
      expect(
        onPage.map(({ ids }) => ids),
        "the sections in each mode and density",
      ).toStrictEqual(views.map(() => sections));
      // A section whose markup is the same in every mode and density draws them through the stylesheet alone.
      const varies = (section: string): boolean =>
        onPage.some(({ markup }) => markup.get(section) !== first.markup.get(section));
      const alone = sections.flatMap((section) =>
        (varies(section) ? views : views.slice(0, 1)).map(({ density, mode }) => ({
          density,
          mode,
          section,
        })),
      );
      const shownAlone = await inTurn(alone, async (view) => shown({ ...view, page }));
      expect(
        shownAlone.map(({ ids }) => ids),
        "each section shown alone",
      ).toStrictEqual(alone.map(({ section }) => [section]));
      expect(logged, "console errors").toStrictEqual([]);
    },
  );
});
