/* `useThemeReader()`: how a grid or a chart reads the theme its canvas draws with. */

import { useSyncExternalStore } from "react";

import { pageWatcher } from "#theme/page.ts";
import type { ThemeReader } from "#theme/page.ts";

/** Reads the theme in effect for an element. A new function whenever the page may have changed it, such as its mode or
 * its density, so an effect that depends on it reads the theme again, and repaints. */
function useThemeReader(): ThemeReader {
  const watcher = pageWatcher(document);
  return useSyncExternalStore(watcher.subscribe, watcher.getSnapshot);
}

export { useThemeReader };
