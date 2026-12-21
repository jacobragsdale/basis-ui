/* The shortcut registry the shell keeps, and the one key listener that answers it: every keyboard shortcut declared via
 * useShortcut, scoped by ShortcutScope and layered by dialog/sheet ShortcutLayer so only the frontmost layer answers
 * keys. The listener takes single combinations and two-key chords, and leaves out plain keys where they are turned off
 * (WCAG 2.1.4). */

import { createContext, use, useEffect, useRef } from "react";

import { inDevelopment } from "./development.ts";
import {
  isPlain,
  matchesCombo,
  onMac,
  readKeys,
  reservedBrowserWarning,
  sequenceText,
} from "./shortcut-keys.ts";
import type { Combo } from "./shortcut-keys.ts";

/** A shortcut as a component declares it. `keys` is a combination such as `mod+k` (Ctrl on Windows, Cmd on a Mac),
 * `shift+?` or `/`, by the grammar shortcut-keys.ts states; `description` is what the `?` overlay says it does. */
interface Shortcut {
  readonly keys: string;
  readonly description: string;
  readonly run: () => void;
}

/** A part of the app whose shortcuts take precedence over those outside it: its name, which the `?` overlay heads
 * them with, how many scopes deep it sits, 1 for one inside none, and the layer it is in: the dialog's whose content
 * holds it, by the id its popup carries in `data-shortcut-layer`, or `null` for the page's. */
interface ShortcutScopeValue {
  readonly name: string;
  readonly depth: number;
  readonly layer: string | null;
}

/** A shortcut as the registry holds it: with its scope, or `null` for the whole app's. */
interface ScopedShortcut extends Shortcut {
  readonly scope: ShortcutScopeValue | null;
}

interface ShortcutRegistry {
  /** Adds a shortcut, and returns the function that removes it. */
  readonly register: (shortcut: ScopedShortcut) => () => void;
  /** The shortcuts registered now, in the order they were. */
  readonly list: () => readonly ScopedShortcut[];
}

const ShortcutContext = createContext<ShortcutRegistry | null>(null);

/** The scope a shortcut declared here belongs to; `null` outside every `ShortcutScope`. */
const ShortcutScopeContext = createContext<ShortcutScopeValue | null>(null);

/** The roles whose element takes a plain key itself. */
const keyTakingRoles = [
  "combobox",
  "listbox",
  "menu",
  "menubar",
  "option",
  "searchbox",
  "spinbutton",
  "textbox",
]
  .map((role) => `[role="${role}"]`)
  .join(",");
/** The controls Enter and Space activate, beside a menu's, which `keyTakingRoles` holds. */
const keyActivated = [
  "a[href]",
  "button",
  "summary",
  ...["button", "checkbox", "link", "radio", "switch", "tab", "treeitem"].map(
    (role) => `[role="${role}"]`,
  ),
].join(",");
const activationKeys = new Set(["Enter", " "]);
const dialogRoles = '[role="alertdialog"],[role="dialog"]';
const layerAttribute = "data-shortcut-layer";
const openDialog = ["alertdialog", "dialog"]
  .map((role) => `[role="${role}"][data-open]:not([aria-modal="false"])`)
  .join(",");

/** The open dialog in front of every other, the last in the document, as each opens in a portal at the body's end;
 * `null` while none is open. */
function frontDialog(doc: Document): Element | null {
  return [...doc.querySelectorAll(openDialog)].at(-1) ?? null;
}

/** The layer a shortcut is in: its dialog's, or `null` for the page's. */
function layerOf(shortcut: ScopedShortcut): string | null {
  return shortcut.scope?.layer ?? null;
}

/** Whether `shortcut` runs with `front` in front of the page: a page's while no dialog is open, and a dialog's while
 * that dialog is the front one. */
function inFront(shortcut: ScopedShortcut, front: Element | null): boolean {
  const layer = layerOf(shortcut);
  return front === null
    ? layer === null
    : layer !== null && front.getAttribute(layerAttribute) === layer;
}

/** Whether a plain key, one without a modifier, belongs to what has focus rather than to `shortcut`: it was typed into
 * a field, or pressed on or inside a control that takes keys itself, or inside a dialog other than the shortcut's, or
 * is an Enter or Space on a button, link or other control it activates. */
function belongsToFocus(event: KeyboardEvent, shortcut: ScopedShortcut): boolean {
  const { target } = event;
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const layer = layerOf(shortcut);
  const dialog = target.closest(dialogRoles);
  return (
    target.isContentEditable ||
    ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName) ||
    target.closest(keyTakingRoles) !== null ||
    (activationKeys.has(event.key) && target.matches(keyActivated)) ||
    (dialog !== null && (layer === null || dialog.getAttribute(layerAttribute) !== layer))
  );
}

/** Whether `event` is the single-step combination `keys` names; never for chords or refused keys. */
function matchesKeys(keys: string, event: KeyboardEvent): boolean {
  const reading = readKeys(keys);
  const [first] = reading.ok ? reading.sequence : [];
  return (
    reading.ok &&
    reading.sequence.length === 1 &&
    first !== undefined &&
    matchesCombo(first, event, onMac())
  );
}

/** The parsed combo sequence for `keys`, or `undefined` when refused. */
function sequenceOf(keys: string): readonly Combo[] | undefined {
  const reading = readKeys(keys);
  return reading.ok ? reading.sequence : undefined;
}

/** A combination or chord written one way, so that `Mod+K` and `ctrl+k`, or `G B` and `g b`, match. */
function normalKeys(keys: string): string {
  const reading = readKeys(keys);
  return reading.ok ? sequenceText(reading.sequence) : keys.toLowerCase();
}

/** Whether a combination or chord starts with a plain key (no `mod` or `alt`), which waits while typing. */
function plainKeys(keys: string): boolean {
  const reading = readKeys(keys);
  const [first] = reading.ok ? reading.sequence : [];
  return !reading.ok || first === undefined || isPlain(first);
}

/** How deep a shortcut's scope sits: 0 for the whole app's. */
function depthOf(shortcut: ScopedShortcut): number {
  return shortcut.scope?.depth ?? 0;
}

/** The shortcut a key press runs, of those whose keys it matches: the innermost scope's, and of two as deep, the
 * first declared. */
function winner(matching: readonly ScopedShortcut[]): ScopedShortcut | undefined {
  const deepest = Math.max(...matching.map((shortcut) => depthOf(shortcut)));
  return matching.find((shortcut) => depthOf(shortcut) === deepest);
}

/** The shortcut already declared that `shortcut` conflicts with: one that takes the same keys at the same depth, in
 * the same layer. A dialog's and the page's never run at once, so they take the same keys freely. */
function conflictOf(
  held: readonly ScopedShortcut[],
  shortcut: ScopedShortcut,
): ScopedShortcut | undefined {
  const keys = normalKeys(shortcut.keys);
  return held.find(
    (other) =>
      normalKeys(other.keys) === keys &&
      depthOf(other) === depthOf(shortcut) &&
      layerOf(other) === layerOf(shortcut),
  );
}

/** The shortcuts a key press can run with `front` in front of the page, as the `?` overlay lists them: of those in
 * the front layer, for each keys, the one the listener picks. */
function answering(
  shortcuts: readonly ScopedShortcut[],
  front: Element | null,
): readonly ScopedShortcut[] {
  const runnable = shortcuts.filter((shortcut) => inFront(shortcut, front));
  const byKeys = Map.groupBy(runnable, ({ keys }) => normalKeys(keys));
  return [...byKeys.values()].flatMap((taking) => {
    const runs = winner(taking);
    return runs === undefined ? [] : [runs];
  });
}

/** The line a conflict logs: the keys, where, the two shortcuts, which one runs, and the fix. */
function conflictLine(first: ScopedShortcut, second: ScopedShortcut): string {
  const where = second.scope === null ? "everywhere" : `on ${second.scope.name}`;
  return `ERROR two shortcuts take ${second.keys} ${where}: "${first.description}" runs and "${second.description}" never does. Give one of them other keys.`;
}

/** How the `?` overlay writes a key: a character in capitals, and a name as a word, such as `Enter`. */
function keyLabel(key: string): string {
  const names: Readonly<Record<string, string>> = {
    " ": "Space",
    arrowdown: "↓",
    arrowleft: "←",
    arrowright: "→",
    arrowup: "↑",
    escape: "Esc",
    pagedown: "PgDn",
    pageup: "PgUp",
  };
  return (
    names[key] ??
    (key.length === 1 ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1))
  );
}

function comboLabels({ mod, alt, shift, key }: Combo): readonly string[] {
  return [
    ...(mod ? [onMac() ? "⌘" : "Ctrl"] : []),
    ...(alt ? ["Alt"] : []),
    ...(shift ? ["Shift"] : []),
    keyLabel(key),
  ];
}

/** How the `?` overlay writes a combination or chord: `Ctrl K`, or `G B`. */
function keyLabels(keys: string): readonly string[] {
  const reading = readKeys(keys);
  if (!reading.ok) {
    return [keys];
  }
  return reading.sequence.flatMap((combo) => comboLabels(combo));
}

function warnReserved(sequence: readonly Combo[]): void {
  const warning = inDevelopment() ? reservedBrowserWarning(sequence) : undefined;
  if (warning !== undefined) {
    // oxlint-disable-next-line eslint/no-console -- dev warning for browser-reserved shortcut collisions.
    console.warn(warning);
  }
}

/** Refuses keys the grammar does not take and warns in development on browser-reserved combos. */
function checkKeys(keys: string): boolean {
  const reading = readKeys(keys);
  if (reading.ok) {
    warnReserved(reading.sequence);
    return true;
  }
  const line = `ERROR the shortcut ${reading.reason}`;
  if (inDevelopment()) {
    throw new Error(line);
  }
  // oxlint-disable-next-line eslint/no-console -- in production the mistake is logged, as a conflict is, never thrown.
  console.error(line);
  return false;
}

/** Declares a keyboard shortcut while the component is shown, inside `ShortcutProvider`. */
function useShortcut(keys: string, description: string, run: () => void): void {
  const registry = use(ShortcutContext);
  const scope = use(ShortcutScopeContext);
  const taken = checkKeys(keys);
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(
    () =>
      taken
        ? registry?.register({
            description,
            keys,
            run: () => {
              latest.current();
            },
            scope,
          })
        : undefined,
    [registry, keys, description, scope, taken],
  );
}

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
  if (shortcut === undefined || (plainKeys(shortcut.keys) && belongsToFocus(event, shortcut))) {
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
  return belongsToFocus(event, probe) ? null : { expiresAt: now + chordTimeoutMs, first: armed };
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

export {
  ShortcutContext,
  ShortcutScopeContext,
  answering,
  conflictLine,
  conflictOf,
  frontDialog,
  inFront,
  keyLabels,
  layerAttribute,
  matchesKeys,
  normalKeys,
  openDialog,
  useKeyListener,
  useShortcut,
};
export type { ScopedShortcut, Shortcut, ShortcutRegistry, ShortcutScopeValue };
