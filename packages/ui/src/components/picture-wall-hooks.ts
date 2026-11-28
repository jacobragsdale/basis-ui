/* What PictureWall measures of the page: its own width, and whether each block of rows is near the screen. */

import { useEffect, useLayoutEffect, useState } from "react";
import type { RefObject } from "react";

/** How far beyond the screen a block is drawn before it scrolls into view. */
const drawAhead = "1600px 0px";
/** The width a wall assumes where nothing is laid out, as in a test's DOM without layout. */
const undrawnWidth = 1200;

/** The element's width, measured before the first paint and again whenever it changes, in whole pixels. */
function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    const measure = (): void => {
      const drawn = element === null ? 0 : Math.floor(element.getBoundingClientRect().width);
      setWidth(drawn > 0 ? drawn : undrawnWidth);
    };
    measure();
    const observer =
      element !== null && typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    if (element !== null) {
      observer?.observe(element);
    }
    return (): void => {
      observer?.disconnect();
    };
  }, [ref]);
  return width;
}

/** Whether the element is within `drawAhead` of the screen, `initially` until the observer first says; always, where
 * there is no observer. Returns the ref callback that names the element, and the answer. */
function useNearScreen(initially: boolean): [(element: Element | null) => void, boolean] {
  const [element, setElement] = useState<Element | null>(null);
  const [near, setNear] = useState(initially || typeof IntersectionObserver !== "function");
  useEffect(() => {
    const seen = (entries: readonly IntersectionObserverEntry[]): void => {
      const entry = entries.at(-1);
      if (entry !== undefined) {
        setNear(entry.isIntersecting);
      }
    };
    const observer =
      element === null || typeof IntersectionObserver !== "function"
        ? null
        : new IntersectionObserver(seen, { rootMargin: drawAhead });
    if (element !== null) {
      observer?.observe(element);
    }
    return (): void => {
      observer?.disconnect();
    };
  }, [element]);
  return [setElement, near];
}

export { useNearScreen, useWidth };
