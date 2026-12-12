/* The command palette, Ctrl+K (Cmd+K on a Mac): every page of the app, from its route tree, any commands the app or
 * active page adds, optional async entity search, and recent commands. */

import { lazy, Suspense, useState } from "react";
import type { ReactElement } from "react";

import type { PaletteCommand } from "./command-palette-context.ts";
import { useShortcut } from "./shortcuts-context.ts";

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

function PaletteBindings({
  commands,
}: {
  readonly commands: readonly PaletteCommand[];
}): ReactElement {
  return (
    <>
      {commands.map(({ id, label, run, shortcut }) =>
        shortcut === undefined ? null : (
          <CommandKeys key={id} keys={shortcut} label={label} run={run} />
        ),
      )}
    </>
  );
}

interface CommandPaletteProps {
  /** The app's own commands, each with its label and what it runs, and its keywords, group, icon and shortcut if it
   * has them, listed after the app's pages. */
  readonly commands?: readonly PaletteCommand[] | undefined;
  /** Optional async entity search (e.g. CUSIPs, accounts, counterparties) run as the user types. */
  readonly searchEntities?:
    | ((query: string, signal: AbortSignal) => Promise<readonly PaletteCommand[]>)
    | undefined;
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
}: CommandPaletteProps): ReactElement {
  const [open, setOpen] = useState<boolean>();
  useShortcut("mod+k", "Open the command palette", () => {
    setOpen(true);
  });
  return (
    <>
      <PaletteBindings commands={commands} />
      {open === undefined ? null : (
        <Suspense>
          <PaletteDialog
            commands={commands}
            searchEntities={searchEntities}
            open={open}
            setOpen={setOpen}
          />
        </Suspense>
      )}
    </>
  );
}

export { CommandPalette };
export type { CommandPaletteProps };
export type { PaletteCommand } from "./command-palette-context.ts";
