/* The page changes that may change any canvas's theme. A canvas reads its theme from computed styles, which CSS cannot
 * announce changing, so the watcher counts the changes that usually mean new values, and nothing else, since each count
 * makes every canvas read its theme and repaint: the class, `data-density` or `data-motion` of `<html>` or `<body>`
 * changing, but never their `style`, which a dialog's scroll lock writes; `data-density` or a `dark` class set on any
 * element, such as a wrapper in the other mode; a stylesheet added to or taken from the head, but no other node;
 * `@basis/ui`'s `themeChangeEvent`, which `applyPreferences` dispatches and which code that changes the theme some
 * other way, such as a variable set on a wrapper, dispatches on the document; the system's colours changing; and a web
 * font arriving after the first paint. Its snapshot suits React's `useSyncExternalStore`. */

import { themeChangeEvent } from "@basis/ui";

import { readTheme } from "./read.ts";
import type { Theme } from "./read.ts";

/** Reads the theme in effect for an element. */
type ThemeReader = (element: Element) => Theme;

/** The system's settings a theme reads: a high contrast palette, and whether it is a dark one. */
const systemQueries = ["(forced-colors: active)", "(prefers-color-scheme: dark)"];

/** The `dark` class in a class attribute's text, found in place: an app changes classes all the time, and each change
 * is read here, so none is split into a list. */
const darkClass = /(?:^|\s)dark(?:\s|$)/u;

/** Whether a change of an attribute below the root may change a canvas's tokens: any change of a theme or a density,
 * and a class that gains or loses `dark`. */
function themed(record: MutationRecord): boolean {
  if (record.attributeName !== "class") {
    return true;
  }
  const { target } = record;
  return (
    target instanceof Element &&
    darkClass.test(record.oldValue ?? "") !== target.classList.contains("dark")
  );
}

/** Calls `changed` when a theme, a density or a mode is shown on an element below the body. An app changes classes
 * all the time, so a class counts only when it gains or loses `dark`. */
function observeBelow(document: Document, changed: () => void): MutationObserver {
  const below = new MutationObserver((records) => {
    if (records.some((record) => themed(record))) {
      changed();
    }
  });
  below.observe(document.body, {
    attributeFilter: ["class", "data-density"],
    attributeOldValue: true,
    subtree: true,
  });
  return below;
}

/** Calls `changed` when a web font arrives, until the returned function is called. A Node DOM, as a test's, has no
 * fonts to load. */
function watchFonts(document: Document, changed: () => void): () => void {
  if (!("fonts" in document)) {
    return (): void => undefined;
  }
  const { fonts } = document;
  fonts.addEventListener("loadingdone", changed);
  return () => {
    fonts.removeEventListener("loadingdone", changed);
  };
}

/** The attributes of `<html>` and `<body>` that carry the page's theme: the `dark` class, which a host's own theme
 * switch may join with a class of its own, and `@basis/ui`'s `data-density` and `data-motion`. The
 * `style` attribute is left out: Base UI's scroll lock writes it on both each time a dialog or a menu opens and closes,
 * and the `color-scheme` that `@basis/ui` writes there always comes with the `dark` class. */
const pageAttributes = ["class", "data-density", "data-motion"];

/** Whether a node added to or taken from the head is a stylesheet: a `<style>`, or a `<link>` whose `rel` names one.
 * A script, a meta tag or a preload changes no token. */
function stylesheet(node: Node): boolean {
  if (!(node instanceof Element)) {
    return false;
  }
  const name = node.localName;
  return (
    name === "style" ||
    (name === "link" &&
      (node.getAttribute("rel") ?? "").toLowerCase().split(/\s+/u).includes("stylesheet"))
  );
}

/** Calls `changed` when a stylesheet is added to the head or taken from it, as a swapped theme is. */
function observeHead(document: Document, changed: () => void): MutationObserver {
  const head = new MutationObserver((records) => {
    if (
      records.some((record) =>
        [...record.addedNodes, ...record.removedNodes].some((node) => stylesheet(node)),
      )
    ) {
      changed();
    }
  });
  head.observe(document.head, { childList: true });
  return head;
}

/** Calls `changed` on every change that may change the page's tokens, until the returned function is called. */
function observe(document: Document, changed: () => void): () => void {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: pageAttributes });
  observer.observe(document.body, { attributeFilter: pageAttributes });
  const head = observeHead(document, changed);
  const below = observeBelow(document, changed);
  const queries = systemQueries.map((query) => document.defaultView?.matchMedia(query));
  for (const query of queries) {
    query?.addEventListener("change", changed);
  }
  const unwatchFonts = watchFonts(document, changed);
  document.addEventListener(themeChangeEvent, changed);
  return () => {
    observer.disconnect();
    head.disconnect();
    below.disconnect();
    for (const query of queries) {
      query?.removeEventListener("change", changed);
    }
    unwatchFonts();
    document.removeEventListener(themeChangeEvent, changed);
  };
}

/** One document's changes, observed while anything subscribes. */
class PageWatcher {
  readonly #document: Document;
  readonly #listeners = new Set<() => void>();
  #read: ThemeReader = readTheme;
  #stop: (() => void) | null = null;

  public constructor(document: Document) {
    this.#document = document;
  }

  /** Calls `listener` on each change, observing the page while anything listens. Returns a function that stops. */
  public readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    this.#stop ??= observe(this.#document, () => {
      this.#changed();
    });
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) {
        this.#stop?.();
        this.#stop = null;
      }
    };
  };

  /** Reads an element's theme: a new function after each change, so that an effect that depends on it runs again. */
  public readonly getSnapshot = (): ThemeReader => this.#read;

  #changed(): void {
    this.#read = (element) => readTheme(element);
    for (const listener of this.#listeners) {
      listener();
    }
  }
}

const watchers = new WeakMap<Document, PageWatcher>();

/** The watcher of a document, one a document. */
function pageWatcher(document: Document): PageWatcher {
  const known = watchers.get(document);
  if (known !== undefined) {
    return known;
  }
  const watcher = new PageWatcher(document);
  watchers.set(document, watcher);
  return watcher;
}

export { pageWatcher };
export type { PageWatcher, ThemeReader };
