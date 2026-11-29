/* useSwipe: a swipe on an element, as a phone's photo apps take one. The element follows the finger, and let go far
 * enough or fast enough it goes on its way and the move happens (the next picture, the one before, or away); short of
 * that it springs back. A swipe sideways is taken only when it is plainly sideways, so the page still scrolls under a
 * finger moving up or down, and a swipe down only from the top of what scrolls, so it never fights the scroll. Two
 * fingers are a pinch, left to the browser. Touch only: a mouse and the keys have the controls and their shortcuts.
 * Under reduced motion the move happens without the slide. The gesture itself is swipe-gesture.ts.
 *
 * It takes the element itself, as a callback ref sets it in state, rather than a ref object: a dialog's element is
 * drawn after its first render and may be drawn again, and the gesture follows each one. */

import { useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

import { bindSwipe, place, reducedMotion, settle } from "./swipe-gesture.ts";
import type { Side, SwipeMoves } from "./swipe-gesture.ts";

interface SwipeOptions {
  /** The element whose scroll a swipe down must start at the top of; the window's unless given. */
  readonly scroller?: HTMLElement | null | undefined;
  /** What the element shows, such as the picture's address: when it changes after a sideways swipe, the new one
   * slides in from the side the finger came from. */
  readonly showing?: string | undefined;
}

/** How far the next element starts to the side as it slides in. */
const slideFrom = "2.5rem";

/** What a swipe on no element leaves to undo. */
function nothing(): void {
  // Nothing was bound.
}

/** After a sideways swipe, slides what is now shown in from the side the finger came from; returns what cancels it. */
function slideIn(
  element: HTMLElement | null,
  went: RefObject<Side | undefined>,
  showing: string | undefined,
): () => void {
  const from = went.current;
  went.current = undefined;
  let frame = 0;
  if (element !== null && from !== undefined && showing !== undefined && !reducedMotion()) {
    const shift = from === "left" ? slideFrom : `-${slideFrom}`;
    place(element, { opacity: "0", transform: `translateX(${shift})`, transition: "none" });
    frame = requestAnimationFrame(() => {
      place(element, { transition: settle });
    });
  }
  return (): void => {
    cancelAnimationFrame(frame);
  };
}

/** Takes swipes on an element: to the left, to the right and down, each a move the caller names, the element
 * following the finger and springing back short of a swipe. Give it the element as a callback ref sets it in state;
 * `null`, before it is drawn, takes none.
 *
 * @use For a picture a phone steps through or sends away with a finger, as a viewer's or a feed's. Give each move
 * a control too, for a mouse and the keys; a swipe is only the shortcut. Lightbox takes swipes already.
 * @see Lightbox, Picture
 *
 * @example
 * ```tsx
 * import { Picture, useSwipe } from "@basis/ui";
 * import { useState } from "react";
 *
 * function Feed({ next }: { readonly next: () => void }) {
 *   const [stage, setStage] = useState<HTMLDivElement | null>(null);
 *   useSwipe(stage, { left: next }, { showing: "harbour" });
 *   return (
 *     <div ref={setStage} className="aspect-video">
 *       <Picture src="/media/harbour.webp" alt="Harbour at dawn" width={1600} height={900} fill />
 *     </div>
 *   );
 * }
 * ```
 */
function useSwipe(
  element: HTMLElement | null,
  moves: SwipeMoves,
  options: SwipeOptions = {},
): void {
  const { scroller, showing } = options;
  const latest = useRef(moves);
  const scrolls = useRef(scroller);
  const went = useRef<Side | undefined>(undefined);
  // The listeners read the last render's moves without being bound again for each.
  useLayoutEffect(() => {
    latest.current = moves;
    scrolls.current = scroller;
  });
  useEffect(() => slideIn(element, went, showing), [element, showing]);
  useEffect(
    () =>
      element === null ? nothing : bindSwipe(element, { moves: latest, scroller: scrolls, went }),
    [element],
  );
}

export { useSwipe };
export type { SwipeOptions };
export type { SwipeMoves } from "./swipe-gesture.ts";
