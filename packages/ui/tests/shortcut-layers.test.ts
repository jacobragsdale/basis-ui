// @vitest-environment happy-dom
/* The shortcut layers: which shortcuts run, and which the `?` overlay lists, with a dialog in front of the page or
 * none. The keys themselves are tested in a browser, in packages/gallery's shortcuts tests. */

import { describe, expect, test } from "vite-plus/test";

import { answering, conflictOf, frontDialog, inFront } from "#components/shortcuts-context.ts";
import type { ScopedShortcut, ShortcutScopeValue } from "#components/shortcuts-context.ts";

/** Does nothing, in place of what a shortcut runs. */
function nothing(): void {
  // Nothing to do.
}

/** A shortcut taking `keys`, described by `description`, in `scope`. */
function shortcut(
  keys: string,
  description: string,
  scope: ShortcutScopeValue | null,
): ScopedShortcut {
  return { description, keys, run: nothing, scope };
}

const trades: ShortcutScopeValue = { depth: 1, layer: null, name: "Trades" };
const ticket: ShortcutScopeValue = { depth: 2, layer: "ticket", name: "the dialog" };

const refresh = shortcut("r", "Refresh the trades", trades);
const book = shortcut("mod+s", "Book the trade", ticket);

const shortcuts = [
  refresh,
  shortcut("mod+s", "Save the view", trades),
  book,
  shortcut("?", "Show the keyboard shortcuts", null),
];

/** An open dialog's popup in the document, of the layer `layer`. */
function openPopup(layer: string): HTMLElement {
  const popup = document.createElement("div");
  popup.setAttribute("role", "dialog");
  popup.dataset["open"] = "";
  popup.dataset["shortcutLayer"] = layer;
  document.body.append(popup);
  return popup;
}

describe(answering, () => {
  test("with nothing in front of the page, as the ? overlay lists them, leaves out a dialog's", () => {
    expect(answering(shortcuts, null).map(({ description }) => description)).toStrictEqual([
      "Refresh the trades",
      "Save the view",
      "Show the keyboard shortcuts",
    ]);
  });

  test("with a dialog in front, is the dialog's alone", () => {
    const popup = openPopup("ticket");
    try {
      expect(
        answering(shortcuts, frontDialog(document)).map(({ description }) => description),
      ).toStrictEqual(["Book the trade"]);
    } finally {
      popup.remove();
    }
  });
});

describe(inFront, () => {
  test("of two open dialogs, the last opened is in front, and runs its own shortcuts alone", () => {
    const below = openPopup("ticket");
    const above = openPopup("confirm");
    try {
      expect([
        frontDialog(document) === above,
        inFront(book, above),
        inFront(book, below),
        inFront(refresh, above),
      ]).toStrictEqual([true, false, true, false]);
    } finally {
      below.remove();
      above.remove();
    }
  });
});

describe(conflictOf, () => {
  test("a dialog's shortcut and the page's do not conflict over the same keys", () => {
    const page = shortcut("mod+s", "Save the view", { ...trades, depth: 2 });
    expect(conflictOf([page], shortcut("mod+s", "Book the trade", ticket))).toBeUndefined();
  });
});
