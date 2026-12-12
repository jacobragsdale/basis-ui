import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";

import { useTelemetry } from "#shell/telemetry.ts";

import type { CommandPaletteProps } from "./command-palette.tsx";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList } from "./command.tsx";
import { CommandDialog } from "./command-dialog.tsx";
import { CommandItem, CommandShortcut } from "./command-item.tsx";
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

/** The app's pages, each with its icon, found by its title or its group. */
function PageItems({
  onRun,
}: {
  readonly onRun: (id: string, action: () => void) => void;
}): ReactElement {
  const entries = useRouteEntries();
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
}: {
  readonly command: PaletteCommand;
  readonly onRun: (id: string, action: () => void) => void;
}): ReactElement {
  const { id, label, run, keywords = [], icon: Icon, shortcut } = command;
  return (
    <CommandItem
      value={label}
      keywords={keywords}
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

/** The palette's list: optional recent commands, entity matches, pages, then grouped commands (capped at 100). */
function PaletteList({
  commands,
  entities,
  recentIds,
  showRecent,
  onRun,
}: {
  readonly commands: readonly PaletteCommand[];
  readonly entities: readonly PaletteCommand[];
  readonly recentIds: readonly string[];
  readonly showRecent: boolean;
  readonly onRun: (id: string, action: () => void) => void;
}): ReactElement {
  const capped = commands.slice(0, maxPaletteItems);
  const recent = showRecent
    ? recentIds.flatMap((id) => {
        const found = capped.find((command) => command.id === id);
        return found === undefined ? [] : [found];
      })
    : [];
  const groups = Map.groupBy(capped, ({ group }) => group ?? defaultGroup);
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
          {entities.map((command) => (
            <CommandEntry key={`entity:${command.id}`} command={command} onRun={onRun} />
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
  const [query, setQuery] = useState("");
  const [recentIds, setRecentIds] = useState<readonly string[]>([]);
  const entities = useEntityResults(query, open, searchEntities);
  const run = (id: string, action: () => void): void => {
    setOpen(false);
    setQuery("");
    setRecentIds((prev) => [id, ...prev.filter((item) => item !== id)].slice(0, maxRecentItems));
    action();
  };
  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery("");
        }
      }}
      title="Go to or run"
    >
      <Command label="Go to or run">
        <CommandInput
          placeholder="Type a page or a command"
          onChange={(event) => {
            setQuery(event.currentTarget.value);
          }}
        />
        <PaletteList
          commands={commands}
          entities={entities}
          recentIds={recentIds}
          showRecent={query.trim() === ""}
          onRun={run}
        />
      </Command>
    </CommandDialog>
  );
}

export { PaletteDialog };
