/* A change of page that the keyboard and a screen reader follow: when the pathname changes, AppShell moves the focus
 * to the new page's heading, or to its main region when the page has none, and speaks the page's title once in a
 * polite live region. Without it, the focus stays on the sidebar's link or falls to the body, and a screen reader
 * hears nothing of the new page.
 *
 * Only the pathname counts: the first page shown keeps the browser's focus, and a change of search parameters, such as
 * a filter or a selection, or of the hash, moves nothing. A dialog that is open keeps its focus. The pathname read is
 * the router's resolved location, which it sets once the new page's matches are loaded; a page that suspends, for a
 * lazy part or a query, renders its heading later, the old page hidden meanwhile, so the focus waits on the main
 * region until a heading is rendered, and moves to it then only if the user has not moved it meanwhile. */

import { useMatches, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import { openDialog } from "./shortcuts-context.ts";

/** How long the focus waits on the main region for the heading of a page that suspends, in milliseconds. */
const headingWait = 10_000;

/** The page's heading in its main region: its first level-1 heading that is rendered. While a page suspends, React
 * keeps the page before it in the document, hidden, so a heading that is not rendered is the old page's. */
function headingIn(region: HTMLElement): HTMLElement | null {
  return [...region.querySelectorAll("h1")].find((heading) => heading.checkVisibility()) ?? null;
}

/** Focuses `target`, making it focusable from script first if it is not, as a heading is not. */
function focusOn(target: HTMLElement): void {
  if (!target.hasAttribute("tabindex")) {
    target.tabIndex = -1;
  }
  target.focus();
}

/** Says `text` once in the live region: a new node each time, so the same title said twice is heard twice. */
function announce(live: HTMLElement | null, text: string): void {
  if (live === null) {
    return;
  }
  const line = live.ownerDocument.createElement("p");
  line.textContent = text;
  live.replaceChildren(line);
}

/** Focuses `region`, and watches it for the heading of a page that has not rendered it yet, which takes the focus
 * when it arrives if the user has left the focus where it was. Returns the function that stops the watch, and its
 * timer with it, so a page left before its heading arrives leaves nothing waiting. */
function waitForHeading(region: HTMLElement): () => void {
  const doc = region.ownerDocument;
  focusOn(region);
  let timer: ReturnType<typeof setTimeout> | undefined = undefined;
  const watcher = new MutationObserver(() => {
    const arrived = headingIn(region);
    if (arrived === null) {
      return;
    }
    clearTimeout(timer);
    watcher.disconnect();
    if (doc.activeElement === region) {
      focusOn(arrived);
    }
  });
  // React shows a page that suspended by inserting it, or by showing again what it hid.
  watcher.observe(region, {
    attributeFilter: ["hidden", "style"],
    attributes: true,
    childList: true,
    subtree: true,
  });
  timer = setTimeout(() => {
    watcher.disconnect();
  }, headingWait);
  return (): void => {
    clearTimeout(timer);
    watcher.disconnect();
  };
}

/** Takes the user to the page just shown in `region`: speaks its title, and moves the focus to its heading, or to the
 * region while the heading has not arrived. Returns the function that stops the watch for a heading still to come, if
 * there is one. */
function arrive(
  region: HTMLElement,
  live: HTMLElement | null,
  title: string | undefined,
): (() => void) | null {
  const doc = region.ownerDocument;
  const heading = headingIn(region);
  announce(live, heading?.textContent ?? title ?? doc.title);
  if (doc.querySelector(openDialog) !== null) {
    return null;
  }
  if (heading === null) {
    return waitForHeading(region);
  }
  focusOn(heading);
  return null;
}

/** Moves the focus and speaks the title on each change of pathname after the first page, as the file's comment says.
 * `main` is the shell's main region, which holds the page, and `live` the polite live region it speaks in. */
function useRouteFocus(
  main: RefObject<HTMLElement | null>,
  live: RefObject<HTMLElement | null>,
): void {
  const pathname = useRouterState({ select: (state) => state.resolvedLocation?.pathname });
  const title = useMatches({ select: (matches) => matches.at(-1)?.staticData.title });
  const latestTitle = useRef(title);
  const shown = useRef(pathname);
  useEffect(() => {
    latestTitle.current = title;
  });
  useEffect(() => {
    const before = shown.current;
    shown.current = pathname;
    const region = main.current;
    const changed =
      region !== null && before !== undefined && pathname !== undefined && pathname !== before;
    const stopWatching = changed ? arrive(region, live.current, latestTitle.current) : null;
    return (): void => {
      stopWatching?.();
    };
  }, [pathname, main, live]);
}

export { useRouteFocus };
