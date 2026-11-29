/* The gesture behind useSwipe: a finger's touch on an element, followed until it lifts. Its direction counts once it
 * has moved past `slop`: plainly sideways toward a move there is, or down from the top of what scrolls toward a move
 * down, or neither, when the browser keeps it, as a scroll. Lifted far or fast enough, the move is made; short of it,
 * the element springs back. */

import type { RefObject } from "react";

interface SwipeMoves {
  /** A swipe to the left: on to the next. */
  readonly left?: (() => void) | undefined;
  /** A swipe to the right: back to the one before. */
  readonly right?: (() => void) | undefined;
  /** A swipe down, from the top of the scroller: away, as closing a viewer. */
  readonly down?: (() => void) | undefined;
}

type Side = "left" | "right";
type Axis = "x" | "y" | "none";

/** What the gesture reads as it runs: the latest moves, the scroller a swipe down starts at the top of, and the side
 * the last sideways swipe went to, which the next element slides in from. */
interface SwipeTarget {
  readonly moves: RefObject<SwipeMoves>;
  readonly scroller: RefObject<HTMLElement | null | undefined>;
  readonly went: RefObject<Side | undefined>;
}

interface Look {
  readonly transform?: string;
  readonly opacity?: string;
  readonly transition: string;
}

interface Travel {
  readonly dx: number;
  readonly dy: number;
  readonly time: number;
}

interface Gesture {
  tracking: boolean;
  x: number;
  y: number;
  time: number;
  axis: Axis | undefined;
}

/** How far the finger must go before its direction counts, in pixels. */
const slop = 10;
/** How far a sideways swipe must go to be taken, in pixels, and a swipe down, further, since closing is the larger
 * step. */
const reach = 72;
const downReach = 100;
/** How fast a short swipe must be to be taken, in pixels a millisecond, once past `flickMin` pixels. */
const flickSpeed = 0.45;
const flickMin = 24;
/** How plainly sideways a sideways swipe must be: its sideways distance over its upright one. */
const sideways = 1.3;
/** How much a swipe toward no move gives: a quarter of the finger's travel. */
const edgeGive = 0.25;
/** A swipe down shrinks the element by up to `shrinkMost` over `shrinkOver` pixels, and fades it by up to `fadeMost`
 * over `fadeOver`. */
const shrinkOver = 1600;
const shrinkMost = 0.15;
const fadeOver = 600;
const fadeMost = 0.5;
/** How long the element takes to leave, in milliseconds, and how long the next has to be drawn before the old one
 * comes back. */
const leave = 180;
const drawn = 600;
const settle = "transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 220ms ease-out";
const leaving = `transform ${String(leave)}ms ease-in, opacity ${String(leave)}ms ease-in`;
const away = { left: "-110%", right: "110%" } as const;

function reducedMotion(): boolean {
  return globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Puts the element where the gesture has it; a look with no transform or opacity puts it back at rest. */
function place(element: HTMLElement, look: Look): void {
  element.style.transition = look.transition;
  element.style.transform = look.transform ?? "";
  element.style.opacity = look.opacity ?? "";
}

/** Whether a swipe has gone far enough, or fast enough, to be taken. */
function taken(distance: number, time: number, far: number): boolean {
  return distance > far || (distance > flickMin && distance / Math.max(1, time) > flickSpeed);
}

/** Which way a gesture goes once the finger has moved past the slop, given the moves there are. */
function axisOf(travel: Travel, moves: SwipeMoves, atTop: boolean): Axis {
  const { dx, dy } = travel;
  if (Math.abs(dx) > Math.abs(dy) * sideways && (dx < 0 ? moves.left : moves.right) !== undefined) {
    return "x";
  }
  return dy > 0 && Math.abs(dy) > Math.abs(dx) && moves.down !== undefined && atTop ? "y" : "none";
}

/** Where the element sits under the finger: beside its place, or below it, smaller and fainter. */
function lookOf(axis: Axis, travel: Travel, moves: SwipeMoves): Look {
  if (axis === "x") {
    const open = (travel.dx < 0 ? moves.left : moves.right) !== undefined;
    return {
      transform: `translateX(${String(open ? travel.dx : travel.dx * edgeGive)}px)`,
      transition: "none",
    };
  }
  const pulled = Math.max(0, travel.dy);
  const scale = 1 - Math.min(pulled / shrinkOver, shrinkMost);
  return {
    opacity: String(1 - Math.min(pulled / fadeOver, fadeMost)),
    transform: `translateY(${String(pulled)}px) scale(${String(scale)})`,
    transition: "none",
  };
}

/** Sends the element off to one side, then makes the move; the next element slides in once drawn, and should none
 * be, the old one comes back. */
function goSideways(element: HTMLElement, swipe: SwipeTarget, side: Side): void {
  const move = swipe.moves.current[side];
  if (move === undefined) {
    return;
  }
  if (reducedMotion()) {
    place(element, { transition: "none" });
    move();
    return;
  }
  swipe.went.current = side;
  place(element, { opacity: "0", transform: `translateX(${away[side]})`, transition: leaving });
  globalThis.setTimeout(() => {
    move();
    globalThis.setTimeout(() => {
      if (swipe.went.current !== undefined) {
        swipe.went.current = undefined;
        place(element, { transition: settle });
      }
    }, drawn);
  }, leave);
}

/** What a lifted finger does: the move it went far or fast enough for, or a spring back. */
function release(
  element: HTMLElement,
  swipe: SwipeTarget,
  lifted: Travel & { readonly axis: Axis },
): void {
  const { axis, ...travel } = lifted;
  const side: Side = travel.dx < 0 ? "left" : "right";
  const { down } = swipe.moves.current;
  if (axis === "x" && taken(Math.abs(travel.dx), travel.time, reach)) {
    goSideways(element, swipe, side);
  } else if (axis === "y" && down !== undefined && taken(travel.dy, travel.time, downReach)) {
    down();
  } else {
    place(element, { transition: settle });
  }
}

/** How far a touch has travelled from where the gesture began. */
function travelOf(gesture: Gesture, touch: Touch, now: number): Travel {
  return { dx: touch.clientX - gesture.x, dy: touch.clientY - gesture.y, time: now - gesture.time };
}

function onStartOf(element: HTMLElement, gesture: Gesture): (event: TouchEvent) => void {
  return (event) => {
    const [touch] = event.touches;
    gesture.tracking = event.touches.length === 1 && touch !== undefined;
    if (touch === undefined || !gesture.tracking) {
      place(element, { transition: settle });
      return;
    }
    Object.assign(gesture, {
      axis: undefined,
      time: event.timeStamp,
      x: touch.clientX,
      y: touch.clientY,
    });
  };
}

function onMoveOf(
  element: HTMLElement,
  swipe: SwipeTarget,
  gesture: Gesture,
): (event: TouchEvent) => void {
  const atTop = (): boolean => (swipe.scroller.current?.scrollTop ?? globalThis.scrollY) <= 0;
  return (event) => {
    const [touch] = event.touches;
    if (!gesture.tracking || touch === undefined) {
      return;
    }
    const travel = travelOf(gesture, touch, event.timeStamp);
    if (gesture.axis === undefined && Math.max(Math.abs(travel.dx), Math.abs(travel.dy)) >= slop) {
      gesture.axis = axisOf(travel, swipe.moves.current, atTop());
    }
    if (gesture.axis === "x" || gesture.axis === "y") {
      event.preventDefault();
      place(element, lookOf(gesture.axis, travel, swipe.moves.current));
    }
  };
}

function onEndOf(
  element: HTMLElement,
  swipe: SwipeTarget,
  gesture: Gesture,
): (event: TouchEvent) => void {
  return (event) => {
    const [touch] = event.changedTouches;
    const { axis, tracking } = gesture;
    gesture.tracking = false;
    if (tracking && touch !== undefined && (axis === "x" || axis === "y")) {
      release(element, swipe, { ...travelOf(gesture, touch, event.timeStamp), axis });
    }
  };
}

/** Listens for swipes on the element; returns what stops it. */
function bindSwipe(element: HTMLElement, swipe: SwipeTarget): () => void {
  const gesture: Gesture = { axis: undefined, time: 0, tracking: false, x: 0, y: 0 };
  const onStart = onStartOf(element, gesture);
  const onMove = onMoveOf(element, swipe, gesture);
  const onEnd = onEndOf(element, swipe, gesture);
  const onCancel = (): void => {
    gesture.tracking = false;
    place(element, { transition: settle });
  };
  element.addEventListener("touchstart", onStart, { passive: true });
  element.addEventListener("touchmove", onMove, { passive: false });
  element.addEventListener("touchend", onEnd, { passive: true });
  element.addEventListener("touchcancel", onCancel, { passive: true });
  return () => {
    element.removeEventListener("touchstart", onStart);
    element.removeEventListener("touchmove", onMove);
    element.removeEventListener("touchend", onEnd);
    element.removeEventListener("touchcancel", onCancel);
  };
}

export { bindSwipe, place, reducedMotion, settle };
export type { Side, SwipeMoves, SwipeTarget };
