/* Context allowing pages to register contextual commands into AppShell's CommandPalette while mounted. */

import { createContext, use, useEffect, useId, useMemo, useState } from "react";
import type { ComponentType, SVGProps } from "react";

import { ShortcutScopeContext } from "./shortcuts-context.ts";
import type { ShortcutScopeValue } from "./shortcuts-context.ts";

/** A command the palette offers beside the app's pages. */
interface PaletteCommand {
  /** What tells it from the others; unique among the commands. */
  readonly id: string;
  /** What the palette shows and the search matches, such as "Refresh prices". */
  readonly label: string;
  /** What choosing it, or pressing its shortcut, does. */
  readonly run: () => void;
  /** More words the search matches, such as `["reload", "update"]`. */
  readonly keywords?: readonly string[] | undefined;
  /** The heading it is listed under, such as "View"; "Commands" unless set. The groups come in the order of their
   * first commands. */
  readonly group?: string | undefined;
  /** The icon before its label, one of `@basis/ui`'s. */
  readonly icon?: ComponentType<SVGProps<SVGSVGElement>> | undefined;
  /** Its keys, such as `mod+shift+r`: shown beside it, listed by `?`, and bound to `run` while the palette is
   * mounted. */
  readonly shortcut?: string | undefined;
}

/** A command with the scope its shortcut is bound in: a page's, whose keys then win over the app's. An app's command
 * has none. */
interface BoundCommand extends PaletteCommand {
  readonly scope?: ShortcutScopeValue | null;
}

interface PageCommandRegistry {
  readonly set: (sourceId: string, commands: readonly BoundCommand[]) => void;
  readonly remove: (sourceId: string) => void;
}

const PageCommandsContext = createContext<PageCommandRegistry | null>(null);

function registerPageCommands(
  registry: PageCommandRegistry,
  sourceId: string,
  commands: readonly BoundCommand[],
): () => void {
  registry.set(sourceId, commands);
  return (): void => {
    registry.remove(sourceId);
  };
}

/** Registers page-scoped commands into `AppShell`'s `CommandPalette` while the calling component is mounted. Their
 * shortcuts are the page's, as `useShortcut`'s are, so they win over the app's commands' for the same keys. */
function usePageCommands(commands: readonly PaletteCommand[]): void {
  const registry = use(PageCommandsContext);
  const scope = use(ShortcutScopeContext);
  const sourceId = useId();
  useEffect(
    () =>
      registry === null
        ? undefined
        : registerPageCommands(
            registry,
            sourceId,
            commands.map((command) => ({ ...command, scope })),
          ),
    [commands, registry, scope, sourceId],
  );
}

/** Holds the registry of active page-scoped commands for `AppShell`. */
function usePageCommandList(): {
  readonly commands: readonly BoundCommand[];
  readonly registry: PageCommandRegistry;
} {
  const [entries, setEntries] = useState<ReadonlyMap<string, readonly BoundCommand[]>>(
    () => new Map(),
  );
  const registry = useMemo<PageCommandRegistry>(
    () => ({
      remove: (sourceId): void => {
        setEntries((prev) => {
          const next = new Map(prev);
          next.delete(sourceId);
          return next;
        });
      },
      set: (sourceId, list): void => {
        setEntries((prev) => new Map(prev).set(sourceId, list));
      },
    }),
    [],
  );
  const commands = useMemo(() => [...entries.values()].flat(), [entries]);
  return { commands, registry };
}

/** The most pages, commands and entities the palette shows, each: typing more of a name finds the rest. */
const maxPaletteItems = 100;
const searchDebounceMs = 200;
const noEntities: readonly PaletteCommand[] = [];

/** What an entity search found, and the query it answered. */
interface EntityResults {
  readonly query: string;
  readonly entities: readonly PaletteCommand[];
}

interface EntitySearchRun {
  readonly query: string;
  readonly signal: AbortSignal;
  readonly searchEntities: (
    query: string,
    signal: AbortSignal,
  ) => Promise<readonly PaletteCommand[]>;
  readonly setResults: (results: EntityResults) => void;
}

async function runEntitySearch({
  query,
  signal,
  searchEntities,
  setResults,
}: EntitySearchRun): Promise<void> {
  try {
    const found = await searchEntities(query, signal);
    if (!signal.aborted) {
      setResults({ entities: found.slice(0, maxPaletteItems), query });
    }
  } catch {
    // Ignore aborted or failed lookups so typing stays smooth.
  }
}

function startEntitySearch(
  query: string,
  searchEntities: (query: string, signal: AbortSignal) => Promise<readonly PaletteCommand[]>,
  setResults: (results: EntityResults) => void,
): () => void {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    runEntitySearch({ query, searchEntities, setResults, signal: controller.signal }).catch(
      reportError,
    );
  }, searchDebounceMs);
  return (): void => {
    clearTimeout(timer);
    controller.abort();
  };
}

/** Debounced async entity search for `CommandPalette`: the entities last found, and whether they answer `search` as it
 * is now, rather than what was typed before it. */
function useEntityResults(
  search: string,
  searchEntities:
    | ((query: string, signal: AbortSignal) => Promise<readonly PaletteCommand[]>)
    | undefined,
): { readonly entities: readonly PaletteCommand[]; readonly current: boolean } {
  const [results, setResults] = useState<EntityResults>({ entities: noEntities, query: "" });
  const query = search.trim();
  useEffect(
    () =>
      searchEntities !== undefined && query !== ""
        ? startEntitySearch(query, searchEntities, setResults)
        : undefined,
    [searchEntities, query],
  );
  return {
    current: results.query === query,
    entities: query === "" ? noEntities : results.entities,
  };
}

export {
  PageCommandsContext,
  maxPaletteItems,
  useEntityResults,
  usePageCommandList,
  usePageCommands,
};
export type { BoundCommand, PageCommandRegistry, PaletteCommand };
