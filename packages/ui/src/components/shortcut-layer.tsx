/* The shortcut layer of a dialog, sheet or popover: what DialogContent, AlertDialogContent, SheetContent and
 * PopoverContent hold their children in, so a shortcut a component inside declares with `useShortcut` runs while the
 * popup is in front, and the page's wait behind it, with nothing asked of the app. The popup carries the layer's id in
 * `data-shortcut-layer`, by which the listener knows the front popup's layer (shortcuts-context.ts). */

import { use, useMemo } from "react";
import type { ReactElement, ReactNode } from "react";

import { ShortcutScopeContext } from "./shortcuts-context.ts";

/** The shortcuts declared inside a dialog's popup, in a layer of their own, named by `layer`, the id its popup
 * carries in `data-shortcut-layer`. */
function ShortcutLayer({
  layer,
  children,
}: {
  readonly layer: string;
  readonly children?: ReactNode;
}): ReactElement {
  const outer = use(ShortcutScopeContext);
  const scope = useMemo(
    () => ({ depth: (outer?.depth ?? 0) + 1, layer, name: "the dialog" }),
    [outer, layer],
  );
  return <ShortcutScopeContext value={scope}>{children}</ShortcutScopeContext>;
}

export { ShortcutLayer };
