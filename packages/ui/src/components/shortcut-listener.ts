/* Document keydown listener for ShortcutProvider: handles single-key shortcuts, two-key chords, dialog-layer
 * isolation, and WCAG 2.1.4 single-key disablement. */

import { useEffect, useRef } from "react";

import { matchesCombo } from "./shortcut-keys.ts";
import type { Combo } from "./shortcut-keys.ts";
import { onMac } from "./shortcut-reading.ts";
import {
  frontDialog,
  inFront,
  matchesKeys,
  plainKeys,
  sequenceOf,
  typedIntoField,
  winner,
} from "./shortcuts-context.ts";
import type { ScopedShortcut, ShortcutRegistry } from "./shortcuts-context.ts";

/** How long the first key of a two-key chord stays armed, in milliseconds. */
const chordTimeoutMs = 1000;

interface PendingChord {
  readonly first: Combo;
  readonly expiresAt: number;
}

function canRunSingleKey(shortcut: ScopedShortcut, singleKeyEnabled: boolean): boolean {
  return singleKeyEnabled || !plainKeys(shortcut.keys) || shortcut.keys.trim() === "?";
}

function sameCombo(left: Combo, right: Combo): boolean {
  return (
    left.key === right.key &&
    left.mod === right.mod &&
    left.alt === right.alt &&
    left.shift === right.shift
  );
}

function matchChordSecond(
  shortcuts: readonly ScopedShortcut[],
  pending: PendingChord,
  event: KeyboardEvent,
): ScopedShortcut | undefined {
  const mac = onMac();
  return winner(
    shortcuts.filter((each) => {
      const seq = sequenceOf(each.keys);
      return (
        seq?.length === 2 &&
        seq[0] !== undefined &&
        seq[1] !== undefined &&
        sameCombo(seq[0], pending.first) &&
        matchesCombo(seq[1], event, mac)
      );
    }),
  );
}

function matchChordFirst(
  shortcuts: readonly ScopedShortcut[],
  event: KeyboardEvent,
): Combo | undefined {
  const mac = onMac();
  for (const each of shortcuts) {
    const seq = sequenceOf(each.keys);
    const first = seq?.length === 2 ? seq[0] : undefined;
    if (first !== undefined && matchesCombo(first, event, mac)) {
      return first;
    }
  }
  return undefined;
}

function runIfAllowed(shortcut: ScopedShortcut | undefined, event: KeyboardEvent): boolean {
  if (shortcut === undefined || (plainKeys(shortcut.keys) && typedIntoField(event, shortcut))) {
    return false;
  }
  event.preventDefault();
  shortcut.run();
  return true;
}

function noop(): void {
  // Placeholder run handler for field-focus check on chord prefix.
}

function armChord(
  event: KeyboardEvent,
  active: readonly ScopedShortcut[],
  now: number,
): PendingChord | null {
  const armed = matchChordFirst(active, event);
  if (armed === undefined) {
    return null;
  }
  const probe: ScopedShortcut = { description: "", keys: armed.key, run: noop, scope: null };
  return typedIntoField(event, probe) ? null : { expiresAt: now + chordTimeoutMs, first: armed };
}

function handleShortcutEvent(
  event: KeyboardEvent,
  active: readonly ScopedShortcut[],
  pending: { current: PendingChord | null },
): void {
  const now = Date.now();
  const held = pending.current;
  pending.current = null;
  if (
    held !== null &&
    now <= held.expiresAt &&
    runIfAllowed(matchChordSecond(active, held, event), event)
  ) {
    return;
  }
  if (runIfAllowed(winner(active.filter((each) => matchesKeys(each.keys, event))), event)) {
    return;
  }
  pending.current = armChord(event, active, now);
}

/** Whether `event` is any step of the shortcut's keys: a single combination, or either key of a chord. */
function namesKey(shortcut: ScopedShortcut, event: KeyboardEvent): boolean {
  const mac = onMac();
  return sequenceOf(shortcut.keys)?.some((combo) => matchesCombo(combo, event, mac)) ?? false;
}

/** Runs single-key and two-key chord shortcuts in the front layer, respecting field focus and WCAG 2.1.4 single-key
 * disablement. */
function useKeyListener(registry: ShortcutRegistry, singleKeyEnabled: boolean): void {
  const pending = useRef<PendingChord | null>(null);
  useEffect(() => {
    const listener = (event: KeyboardEvent): void => {
      if (event.repeat || event.defaultPrevented) {
        return;
      }
      const named = registry
        .list()
        .filter((each) => namesKey(each, event) && canRunSingleKey(each, singleKeyEnabled));
      // Most keys are part of no shortcut, so the document is searched for an open dialog only for one that is.
      if (named.length === 0) {
        pending.current = null;
        return;
      }
      const front = frontDialog(document);
      const active = named.filter((each) => inFront(each, front));
      handleShortcutEvent(event, active, pending);
    };
    document.addEventListener("keydown", listener);
    return (): void => {
      document.removeEventListener("keydown", listener);
    };
  }, [registry, singleKeyEnabled]);
}

export { useKeyListener };
