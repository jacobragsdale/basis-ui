import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";

import { useTelemetry } from "#shell/telemetry.ts";

import type { CommandPaletteProps } from "./command-palette.tsx";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList } from "./command.tsx";
import { CommandDialog } from "./command-dialog.tsx";
import { CommandItem, CommandShortcut } from "./command-item.tsx";
import { useCommand } from "./command-context.ts";
import { maxPaletteItems, useEntityResults } from "./command-palette-context.ts";
import type { PaletteCommand } from "./command-palette-context.ts";
import { useRouteEntries } from "./route-entries.ts";
import { keyLabels } from "./shortcuts-context.ts";

const defaultGroup = "Commands";
const maxRecentItems = 5;

/** A command's shortcut as the palette shows it, such as `Ctrl+Shift+R`. */
function shortcutText(keys: string): string {
  return keyLabels(keys).join("+");
}

/** The app's pages that match the search by their title or group, at most 100, each with its icon. */
function PageItems({
  onRun,
}: {
  readonly onRun: (id: string, action: () => void) => void;
}): ReactElement {
  const { matches } = useCommand("PageItems");
  const entries = useRouteEntries().filter(({ title, group }) =>
    matches(title, group === undefined ? [] : [group]),
  );
  const navigate = useNavigate();
  const telemetry = useTelemetry();
  const report = (failure: unknown): void => {
    telemetry.error(failure, { source: "command-palette" });
  };
  return (
    <CommandGroup heading="Go to">
      {entries.slice(0, maxPaletteItems).map(({ id, title, to, icon: Icon, group }) => (
        <CommandItem
          key={id}
          value={title}
          keywords={group === undefined ? [] : [group]}
          onSelect={() => {
            onRun(`route:${id}`, () => {
              navigate({ to }).catch(report);
            });
          }}
        >
          {Icon === undefined ? null : <Icon />}
          {title}
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

function CommandEntry({
  command,
  onRun,
  forceMount = false,
}: {
  readonly command: PaletteCommand;
  readonly onRun: (id: string, action: () => void) => void;
  readonly forceMount?: boolean;
}): ReactElement {
  const { id, label, run, keywords = [], icon: Icon, shortcut } = command;
  return (
    <CommandItem
      value={label}
      keywords={keywords}
      forceMount={forceMount}
      onSelect={() => {
        onRun(id, run);
      }}
    >
      {Icon === undefined ? null : <Icon />}
      {label}
      {shortcut === undefined ? null : <CommandShortcut>{shortcutText(shortcut)}</CommandShortcut>}
    </CommandItem>
  );
}

/** The palette's list: recent commands before anything is typed, the entities a search found, pages, then grouped
 * commands. The cap of 100 is on the matches, so every page and command can be found. */
function PaletteList({
  commands,
  searchEntities,
  recentIds,
  onRun,
}: {
  readonly commands: readonly PaletteCommand[];
  readonly searchEntities: CommandPaletteProps["searchEntities"];
  readonly recentIds: readonly string[];
  readonly onRun: (id: string, action: () => void) => void;
}): ReactElement {
  const { matches, search } = useCommand("PaletteList");
  const { entities, current } = useEntityResults(search, searchEntities);
  const recent =
    search.trim() === ""
      ? recentIds.flatMap((id) => commands.find((command) => command.id === id) ?? [])
      : [];
  const matching = commands
    .filter(({ label, keywords = [] }) => matches(label, keywords))
    .slice(0, maxPaletteItems);
  const groups = Map.groupBy(matching, ({ group }) => group ?? defaultGroup);
  return (
    <CommandList>
      <CommandEmpty>Nothing matches.</CommandEmpty>
      {recent.length > 0 ? (
        <CommandGroup heading="Recent">
          {recent.map((command) => (
            <CommandEntry key={`recent:${command.id}`} command={command} onRun={onRun} />
          ))}
        </CommandGroup>
      ) : null}
      {entities.length > 0 ? (
        <CommandGroup heading="Matches">
          {/* The search chose what matches; what it found for the text before this must match this text itself. */}
          {entities.map((command) => (
            <CommandEntry
              key={`entity:${command.id}`}
              command={command}
              onRun={onRun}
              forceMount={current}
            />
          ))}
        </CommandGroup>
      ) : null}
      <PageItems onRun={onRun} />
      {[...groups.entries()].map(([heading, grouped]) => (
        <CommandGroup key={heading} heading={heading}>
          {grouped.map((command) => (
            <CommandEntry key={command.id} command={command} onRun={onRun} />
          ))}
        </CommandGroup>
      ))}
    </CommandList>
  );
}

function PaletteDialog({
  commands,
  searchEntities,
  open,
  setOpen,
}: {
  readonly commands: readonly PaletteCommand[];
  readonly searchEntities: CommandPaletteProps["searchEntities"];
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
}): ReactElement {
  const [recentIds, setRecentIds] = useState<readonly string[]>([]);
  const run = (id: string, action: () => void): void => {
    setOpen(false);
    setRecentIds((prev) => [id, ...prev.filter((item) => item !== id)].slice(0, maxRecentItems));
    action();
  };
  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Go to or run">
      <Command label="Go to or run">
        <CommandInput placeholder="Type a page or a command" />
        <PaletteList
          commands={commands}
          searchEntities={searchEntities}
          recentIds={recentIds}
          onRun={run}
        />
      </Command>
    </CommandDialog>
  );
}

export { PaletteDialog };
