/* The grid's work on a scroll and a pointer's move, which a shared Citrix CPU pays at 60 frames a second: a scroll
 * reads where it is scrolled to and nothing of the scroll's box, which would make the browser lay the page out, and
 * hiding a tooltip already hidden writes nothing to the page. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { GridDom } from "#grid/dom.ts";

import { countedBytes } from "./data.ts";
import { canvasOf, drawn, renderGrid } from "./grid-helpers.tsx";

/** Counts the reads of the scroll's box on `element`, and of any element's computed style, until `stop` is called. */
function countBoxReads(element: HTMLElement): { reads: string[]; stop: () => void } {
  const reads: string[] = [];
  const names = ["clientHeight", "clientWidth", "offsetHeight"] as const;
  for (const name of names) {
    const own =
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, name) ??
      Object.getOwnPropertyDescriptor(Element.prototype, name);
    Object.defineProperty(element, name, {
      configurable: true,
      get(): unknown {
        reads.push(name);
        return own?.get?.call(element);
      },
    });
  }
  const computed = globalThis.getComputedStyle;
  globalThis.getComputedStyle = (...args): CSSStyleDeclaration => {
    reads.push("getComputedStyle");
    return computed(...args);
  };
  return {
    reads,
    stop: (): void => {
      globalThis.getComputedStyle = computed;
      for (const name of names) {
        Reflect.deleteProperty(element, name);
      }
    },
  };
}

test("a scroll reads where the grid is scrolled to, and nothing of its box", async () => {
  const { grid } = await renderGrid({ source: (): ArrayBuffer => countedBytes(500) }, "500");
  const scroll = grid.element();
  if (!(scroll instanceof HTMLElement)) {
    throw new TypeError("The grid is no element.");
  }
  await drawn();
  const counted = countBoxReads(scroll);
  try {
    scroll.scrollTop += 24 * 3;
    await drawn();
    scroll.scrollTop += 24 * 3;
    await drawn();
  } finally {
    counted.stop();
  }
  expect(counted.reads).toStrictEqual([]);
  await expect.element(grid).toHaveAttribute("aria-rowcount", "500");
});

test("hiding a tooltip already hidden writes nothing, and showing one writes only what changed", async () => {
  const { grid } = await renderGrid();
  const parts = {
    body: document.createElement("div"),
    canvas: canvasOf(grid),
    menuAnchor: document.createElement("span"),
    pinnedEdge: document.createElement("div"),
    scroll: document.createElement("div"),
    spacer: document.createElement("div"),
    tooltip: document.createElement("div"),
  };
  parts.tooltip.hidden = true;
  const dom = new GridDom(parts);
  const changes: string[] = [];
  const observer = new MutationObserver((records) => {
    changes.push(...records.map((record) => record.attributeName ?? record.type));
  });
  observer.observe(parts.tooltip, { attributes: true, childList: true, characterData: true });
  const settle = async (): Promise<string[]> => {
    await Promise.resolve();
    return changes.splice(0);
  };
  dom.tooltip(null);
  await settle();
  dom.tooltip(null);
  dom.tooltip(null);
  expect(await settle()).toStrictEqual([]);
  dom.tooltip({ text: "1,234.50", x: 10, y: 20 });
  const shown = await settle();
  expect(shown.length).toBeGreaterThan(0);
  dom.tooltip({ text: "1,234.50", x: 10, y: 20 });
  expect(await settle()).toStrictEqual([]);
  dom.tooltip({ text: "1,234.50", x: 12, y: 20 });
  expect(await settle()).toStrictEqual(["style"]);
  dom.tooltip(null);
  const hidden = await settle();
  expect(hidden.length).toBeGreaterThan(0);
  dom.tooltip(null);
  expect(await settle()).toStrictEqual([]);
  observer.disconnect();
  await userEvent.unhover(canvasOf(grid));
});
