/* useLivePolling: pauses periodic TanStack Query refetches while the user hovers, focuses, or interacts with a live
 * table or blotter, or toggles pause manually, so numbers never jump out from under the cursor mid-read. */

import { useState } from "react";
import type { FocusEvent } from "react";

/** Options for `useLivePolling`. */
interface LivePollingOptions {
  /** Polling interval in milliseconds when active. */
  readonly intervalMs: number;
  /** Master enable flag; `true` by default. */
  readonly enabled?: boolean | undefined;
  /** Whether pointer hover or keyboard focus inside the container pauses polling; `true` by default. */
  readonly pauseOnInteract?: boolean | undefined;
}

/** Props spread onto the table, grid, or panel container to pause polling during interaction. */
interface LivePollingInteractionProps {
  readonly onBlurCapture: (event: FocusEvent<HTMLElement>) => void;
  readonly onFocusCapture: () => void;
  readonly onMouseEnter: () => void;
  readonly onMouseLeave: () => void;
}

/** Return value of `useLivePolling`. */
interface LivePollingState {
  /** Whether polling is currently paused (manually or by pointer/focus interaction). */
  readonly paused: boolean;
  /** Whether the user explicitly paused polling with `togglePaused` or `setPaused`. */
  readonly manuallyPaused: boolean;
  /** Value to pass directly to TanStack Query's `refetchInterval`. */
  readonly refetchInterval: number | false;
  /** Toggles manual pause on or off. */
  readonly togglePaused: () => void;
  /** Explicitly sets manual pause state. */
  readonly setPaused: (paused: boolean) => void;
  /** Spread onto the live region container to pause while hovered or focused. */
  readonly interactionProps: LivePollingInteractionProps;
}

/** Pauses TanStack Query `refetchInterval` while the user hovers or focuses the live container, or manually pauses
 * updates, preventing rows from shifting mid-read or mid-click. */
function useLivePolling({
  intervalMs,
  enabled = true,
  pauseOnInteract = true,
}: LivePollingOptions): LivePollingState {
  const [manuallyPaused, setManuallyPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);

  const interacting = pauseOnInteract && (hovering || focused);
  const paused = !enabled || manuallyPaused || interacting;

  return {
    interactionProps: {
      onBlurCapture: (event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          setFocused(false);
        }
      },
      onFocusCapture: () => {
        setFocused(true);
      },
      onMouseEnter: () => {
        setHovering(true);
      },
      onMouseLeave: () => {
        setHovering(false);
      },
    },
    manuallyPaused,
    paused,
    refetchInterval: paused ? false : intervalMs,
    setPaused: setManuallyPaused,
    togglePaused: () => {
      setManuallyPaused((was) => !was);
    },
  };
}

export { useLivePolling };
export type { LivePollingInteractionProps, LivePollingOptions, LivePollingState };
