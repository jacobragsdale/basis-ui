/* What makes every canvas read its tokens again: the page watcher counts a change for each thing that may have changed
 * them, and for nothing else, since each count repaints every canvas on the page. */

import { themeChangeEvent } from "@basis/ui";
import { afterEach, expect, test } from "vite-plus/test";

import { pageWatcher } from "#theme/page.ts";

/** Runs `change`, then waits for the mutation observers, and says how many changes the watcher counted. */
async function counted(change: () => void): Promise<number> {
  const watcher = pageWatcher(document);
  let calls = 0;
  const stop = watcher.subscribe(() => {
    calls += 1;
  });
  try {
    change();
    // Mutation observers report in a microtask, before a task the test waits for.
    const { promise, resolve } = Promise.withResolvers<undefined>();
    setTimeout(resolve, 0);
    await promise;
    return calls;
  } finally {
    stop();
  }
}

const wrapper = document.createElement("div");
document.body.append(wrapper);
const inner = document.createElement("div");
wrapper.append(inner);

/** The attributes of `<html>` and `<body>` the tests change, as they were before them. */
const pageAttributes = [
  "class",
  "style",
  "aria-hidden",
  "data-theme",
  "data-density",
  "data-motion",
];
const pageElements = [document.documentElement, document.body];
const pageBefore = pageElements.map((element) =>
  pageAttributes.map((name) => element.getAttribute(name)),
);

afterEach(() => {
  delete wrapper.dataset["theme"];
  delete inner.dataset["density"];
  inner.className = "";
  for (const [index, element] of pageElements.entries()) {
    for (const [at, name] of pageAttributes.entries()) {
      const value = pageBefore[index]?.[at] ?? null;
      if (value === null) {
        element.removeAttribute(name);
      } else {
        element.setAttribute(name, value);
      }
    }
  }
});

test(`counts ${themeChangeEvent} on the document, which code that changes tokens some other way dispatches`, async () => {
  expect(
    await counted(() => {
      document.dispatchEvent(new Event(themeChangeEvent));
    }),
  ).toBe(1);
});

test("counts a theme or a density shown on an element below the body, as on a wrapper", async () => {
  expect(
    await counted(() => {
      wrapper.dataset["theme"] = "sea";
    }),
  ).toBe(1);
  expect(
    await counted(() => {
      inner.dataset["density"] = "comfortable";
    }),
  ).toBe(1);
});

test("counts a class below the body only when it gains or loses dark", async () => {
  expect(
    await counted(() => {
      inner.className = "flex gap-2";
    }),
  ).toBe(0);
  expect(
    await counted(() => {
      inner.className = "flex gap-2 dark";
    }),
  ).toBe(1);
  expect(
    await counted(() => {
      inner.className = "dark";
    }),
  ).toBe(0);
});

test("counts a stylesheet added to the head, as a swapped theme is", async () => {
  const style = document.createElement("style");
  expect(
    await counted(() => {
      document.head.append(style);
    }),
  ).toBe(1);
  const link = document.createElement("link");
  link.rel = "alternate Stylesheet";
  link.href = "data:text/css,";
  expect(
    await counted(() => {
      document.head.append(link);
    }),
  ).toBe(1);
  expect(
    await counted(() => {
      style.remove();
      link.remove();
    }),
  ).toBe(1);
});

test("does not count a script, a meta tag or a preload added to the head", async () => {
  const script = document.createElement("script");
  script.type = "application/json";
  const meta = document.createElement("meta");
  meta.name = "parallax-test";
  const preload = document.createElement("link");
  preload.rel = "preload";
  preload.as = "style";
  preload.href = "data:text/css,";
  expect(
    await counted(() => {
      document.head.append(script, meta, preload);
    }),
  ).toBe(0);
  expect(
    await counted(() => {
      script.remove();
      meta.remove();
      preload.remove();
    }),
  ).toBe(0);
});

test("does not count a style written on the root or the body, as a dialog's scroll lock writes it", async () => {
  const root = document.documentElement;
  const { body } = document;
  expect(
    await counted(() => {
      root.style.overflow = "hidden";
      body.style.paddingRight = "15px";
      body.style.setProperty("--scrollbar-width", "15px");
    }),
  ).toBe(0);
  expect(
    await counted(() => {
      root.style.removeProperty("overflow");
      body.style.removeProperty("padding-right");
      body.style.removeProperty("--scrollbar-width");
    }),
  ).toBe(0);
  expect(
    await counted(() => {
      root.setAttribute("aria-hidden", "true");
    }),
  ).toBe(0);
});

test.each([
  ["a theme", "data-theme", "high-contrast"],
  ["a density", "data-density", "comfortable"],
  ["a motion", "data-motion", "reduced"],
  ["a mode", "class", "dark"],
])("counts %s set on the root, as the preferences put it", async (_what, name, value) => {
  expect(
    await counted(() => {
      document.documentElement.setAttribute(name, value);
    }),
  ).toBe(1);
});

test("counts a class set on the body, as a host's own theme switch sets it", async () => {
  expect(
    await counted(() => {
      document.body.classList.add("branded");
    }),
  ).toBe(1);
});
