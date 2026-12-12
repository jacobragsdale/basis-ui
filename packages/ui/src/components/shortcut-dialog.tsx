/* Loaded on the first press of ? while bindings remain active in the shell. */
import type { ReactElement } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./dialog.tsx";
import { Kbd, KbdGroup } from "./kbd.tsx";
import { Label } from "./label.tsx";
import { answering, keyLabels } from "./shortcuts-context.ts";
import type { ScopedShortcut, ShortcutRegistry, ShortcutScopeValue } from "./shortcuts-context.ts";
import { Switch } from "./switch.tsx";
import { Table, TableBody, TableCell, TableHead, TableRow } from "./table.tsx";

/** The shortcuts that answer with nothing in front of the page, by scope, the innermost scope first and the whole
 * app's last. `?` is the app's own key, so the overlay opens only from the page, and lists what runs there: a dialog's
 * shortcuts, which run only in front of it, are left out. */
function byScope(
  shortcuts: readonly ScopedShortcut[],
): readonly (readonly [ShortcutScopeValue | null, readonly ScopedShortcut[]])[] {
  const groups = [...Map.groupBy(answering(shortcuts, null), ({ scope }) => scope).entries()];
  return groups.toSorted(([one], [other]) => (other?.depth ?? 0) - (one?.depth ?? 0));
}

/** The `?` overlay: every shortcut the page has, with its keys, each keys once, under its scope's name, or
 * "Everywhere" for the app's own. */
function ShortcutList({ registry }: { readonly registry: ShortcutRegistry }): ReactElement {
  return (
    <Table>
      {byScope(registry.list()).map(([scope, shortcuts]) => (
        <TableBody key={scope?.name ?? ""}>
          <TableRow>
            <TableHead colSpan={2} scope="rowgroup">
              {scope?.name ?? "Everywhere"}
            </TableHead>
          </TableRow>
          {shortcuts.map((shortcut) => (
            <TableRow key={shortcut.keys}>
              <TableCell>{shortcut.description}</TableCell>
              <TableCell>
                <KbdGroup>
                  {keyLabels(shortcut.keys).map((label) => (
                    <Kbd key={label}>{label}</Kbd>
                  ))}
                </KbdGroup>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      ))}
    </Table>
  );
}

function ShortcutDialog({
  registry,
  open,
  setOpen,
  allowSingleKey,
  setAllowSingleKey,
}: {
  readonly registry: ShortcutRegistry;
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly allowSingleKey: boolean;
  readonly setAllowSingleKey: (checked: boolean) => void;
}): ReactElement {
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>What each key does on this page.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-2 rounded-md border border-edge px-3 py-2">
          <Label htmlFor="basis-single-key-shortcuts">
            <span className="text-xs font-normal">Enable single-key shortcuts</span>
          </Label>
          <Switch
            id="basis-single-key-shortcuts"
            checked={allowSingleKey}
            onCheckedChange={setAllowSingleKey}
          />
        </div>
        <ShortcutList registry={registry} />
      </DialogContent>
    </Dialog>
  );
}

export { ShortcutDialog };
