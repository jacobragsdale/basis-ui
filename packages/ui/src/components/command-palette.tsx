/* The command palette, Ctrl+K (Cmd+K on a Mac): every page of the app, from its route tree, any commands the app or
 * active page adds, optional async entity search, and recent commands. */

import { lazy, Suspense, use, useState } from "react";
import type { ReactElement } from "react";

import type { BoundCommand, PaletteCommand } from "./command-palette-context.ts";
import { useControlled } from "./field-state.ts";
import { ShortcutScopeContext, useShortcut } from "./shortcuts-context.ts";

/** Keep bindings live from startup. Load the searchable list the first time the palette opens. */
const PaletteDialog = lazy(async () => {
  const { PaletteDialog: dialog } = await import("./palette-dialog.tsx");
  return { default: dialog };
});

const noCommands: readonly PaletteCommand[] = [];

/** Binds a command's shortcut to its `run`. */
function CommandKeys({
  keys,
  label,
  run,
}: {
  readonly keys: string;
  readonly label: string;
  readonly run: () => void;
}): null {
  useShortcut(keys, label, run);
  return null;
}

/** Binds each command's shortcut, a page's in the page's scope and an app's in the palette's own. */
function PaletteBindings({
  commands,
}: {
  readonly commands: readonly BoundCommand[];
}): ReactElement {
  const own = use(ShortcutScopeContext);
  return (
    <>
      {commands.map(({ id, label, run, shortcut, scope = own }) =>
        shortcut === undefined ? null : (
          <ShortcutScopeContext key={id} value={scope}>
            <CommandKeys keys={shortcut} label={label} run={run} />
          </ShortcutScopeContext>
        ),
      )}
    </>
  );
}

interface CommandPaletteProps {
  /** The app's own commands, each with its label and what it runs, and its keywords, group, icon and shortcut if it
   * has them, listed after the app's pages. */
  readonly commands?: readonly PaletteCommand[] | undefined;
  /** Optional async entity search (e.g. CUSIPs, accounts, counterparties) run as the user types. Every match it
   * answers shows, whether or not its label holds what was typed. */
  readonly searchEntities?:
    | ((query: string, signal: AbortSignal) => Promise<readonly PaletteCommand[]>)
    | undefined;
  /** Whether the palette is open, for a page that opens it from a button of its own. Leave it out and the palette
   * keeps it. */
  readonly open?: boolean | undefined;
  /** Called to open or close it: Ctrl+K opens it, and Escape, a click outside and a chosen command close it. */
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
}

/** Opens with Ctrl+K and goes to any page of the app, runs commands, or searches entities. `AppShell` holds one.
 *
 * @use AppShell holds one, and takes its `commands` and `searchEntities`; use it alone only in a layout of the app's
 * own. For a searchable list inside a page, use Command.
 * @see AppShell, Command, CommandDialog, useShortcut, usePageCommands
 *
 * @example
 * ```tsx
 * import { CommandPalette, RefreshCwIcon, ShortcutProvider } from "@basis/ui";
 *
 * <ShortcutProvider>
 *   <CommandPalette
 *     commands={[
 *       {
 *         group: "Prices",
 *         icon: RefreshCwIcon,
 *         id: "refresh",
 *         keywords: ["reload"],
 *         label: "Refresh prices",
 *         run: () => undefined,
 *         shortcut: "mod+shift+r",
 *       },
 *     ]}
 *   />
 * </ShortcutProvider>;
 * ```
 */
function CommandPalette({
  commands = noCommands,
  searchEntities,
  open: givenOpen,
  onOpenChange,
}: CommandPaletteProps): ReactElement {
  const [open, setOpen] = useControlled({
    initial: () => false,
    onChange: onOpenChange,
    same: (left, right) => left === right,
    value: givenOpen,
  });
  const [opened, setOpened] = useState(false);
  if (open && !opened) {
    setOpened(true);
  }
  useShortcut("mod+k", "Open the command palette", () => {
    setOpen(true);
  });
  return (
    <>
      <PaletteBindings commands={commands} />
      {opened ? (
        <Suspense>
          <PaletteDialog
            commands={commands}
            searchEntities={searchEntities}
            open={open}
            setOpen={setOpen}
          />
        </Suspense>
      ) : null}
    </>
  );
}

export { CommandPalette };
export type { CommandPaletteProps };
export type { PaletteCommand } from "./command-palette-context.ts";
