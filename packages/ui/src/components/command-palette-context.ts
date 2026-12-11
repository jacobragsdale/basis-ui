/* Context allowing pages to register contextual commands into AppShell's CommandPalette while mounted. */

import { createContext, use, useEffect, useId, useMemo, useState } from "react";
import type { ComponentType, SVGProps } from "react";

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

interface PageCommandRegistry {
  readonly set: (sourceId: string, commands: readonly PaletteCommand[]) => void;
  readonly remove: (sourceId: string) => void;
}

const PageCommandsContext = createContext<PageCommandRegistry | null>(null);

function registerPageCommands(
  registry: PageCommandRegistry,
  sourceId: string,
  commands: readonly PaletteCommand[],
): () => void {
  registry.set(sourceId, commands);
  return (): void => {
    registry.remove(sourceId);
  };
}

/** Registers page-scoped commands into `AppShell`'s `CommandPalette` while the calling component is mounted. */
function usePageCommands(commands: readonly PaletteCommand[]): void {
  const registry = use(PageCommandsContext);
  const sourceId = useId();
  useEffect(
    () => (registry === null ? undefined : registerPageCommands(registry, sourceId, commands)),
    [commands, registry, sourceId],
  );
}

/** Holds the registry of active page-scoped commands for `AppShell`. */
function usePageCommandList(): {
  readonly commands: readonly PaletteCommand[];
  readonly registry: PageCommandRegistry;
} {
  const [entries, setEntries] = useState<ReadonlyMap<string, readonly PaletteCommand[]>>(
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

const maxPaletteItems = 100;
const searchDebounceMs = 200;
const noEntities: readonly PaletteCommand[] = [];

interface EntitySearchRun {
  readonly query: string;
  readonly signal: AbortSignal;
  readonly searchEntities: (
    query: string,
    signal: AbortSignal,
  ) => Promise<readonly PaletteCommand[]>;
  readonly setResults: (results: readonly PaletteCommand[]) => void;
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
      setResults(found.slice(0, maxPaletteItems));
    }
  } catch {
    // Ignore aborted or failed lookups so typing stays smooth.
  }
}

function startEntitySearch(
  query: string,
  searchEntities: (query: string, signal: AbortSignal) => Promise<readonly PaletteCommand[]>,
  setResults: (results: readonly PaletteCommand[]) => void,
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

/** Debounced async entity search for `CommandPalette`. */
function useEntityResults(
  query: string,
  open: boolean,
  searchEntities:
    | ((query: string, signal: AbortSignal) => Promise<readonly PaletteCommand[]>)
    | undefined,
): readonly PaletteCommand[] {
  const [results, setResults] = useState<readonly PaletteCommand[]>(noEntities);
  const trimmed = query.trim();
  useEffect(
    () =>
      open && searchEntities !== undefined && trimmed !== ""
        ? startEntitySearch(trimmed, searchEntities, setResults)
        : undefined,
    [open, searchEntities, trimmed],
  );
  return !open || trimmed === "" ? noEntities : results;
}

export {
  PageCommandsContext,
  maxPaletteItems,
  useEntityResults,
  usePageCommandList,
  usePageCommands,
};
export type { PageCommandRegistry, PaletteCommand };
