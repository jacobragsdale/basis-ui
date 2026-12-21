/* `<ParallaxProvider>`: the page's engine and the tokens parallax draws with, for the React tree inside it. */

import { useEffect, useInsertionEffect, useMemo, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import { ParallaxClient } from "#engine/client.ts";
import { packagedWorker } from "#engine/packaged-worker.ts";
import type { WorkerSource } from "#engine/client.ts";
import { pageWatcher } from "#theme/page.ts";
import { installTokenStyles } from "#theme/tokens.ts";

import { ParallaxClientContext, PageStateContext } from "./context.ts";

interface ParallaxProviderProps {
  /**
   * Where the engine's worker comes from. Leave it out: the package starts its own worker, which an app's bundler finds
   * beside the package's code. A test or a page that serves the worker itself passes a function that starts one, or
   * the URL that serves `@basis/ui/analytics/worker`. Define it outside the component, or let the React Compiler keep it: a
   * different worker starts a new engine, without the data.
   */
  readonly worker?: WorkerSource;
  /**
   * Starts the worker when the provider mounts, rather than when the first data loads, so that the first rows show
   * sooner. Every page under the provider then downloads the engine, about 1 MB compressed, whether or not it shows
   * parallax. Off by default.
   */
  readonly prewarm?: boolean;
  /** The part of the app that shows parallax: every grid, pivot and chart inside it uses the one engine. */
  readonly children?: ReactNode;
}

/** The event `@basis/ui`'s shell raises on the window when the signed-in user becomes another, or nobody. Parallax
 * knows it by its name alone, so it never depends on the shell. */
const sessionChangeEvent = "basis:sessionchange";

const sessionChanged =
  "The signed-in user changed, so parallax dropped the data it held for the user before; it loads again.";

/** Drops every dataset and view when the signed-in user changes, so one user's rows are never on screen, or
 * exportable, for the next, and each dataset loads again for the user now signed in. */
function useSessionChanges(client: ParallaxClient): void {
  useEffect(() => {
    const renew = (): void => {
      client.renew(sessionChanged);
    };
    globalThis.addEventListener(sessionChangeEvent, renew);
    return (): void => {
      globalThis.removeEventListener(sessionChangeEvent, renew);
    };
  }, [client]);
}

/**
 * Starts parallax's engine for the tree inside it, in a Web Worker, and ends it, freeing its memory, when it unmounts.
 * It installs the canvases' tokens, and follows the page's mode and density, so that every grid, pivot and chart
 * inside repaints when they change. When `@basis/ui`'s shell says the signed-in user changed, with its
 * `basis:sessionchange` event, it drops every dataset and view, and each dataset loads again for the user now signed
 * in. Without a Web Worker, as in a test's Node DOM, it starts no engine, and its datasets wait as `loading`.
 *
 * @use Once, around the part of the app that shows a Grid, a Pivot or a Chart, since it starts the engine's worker. Put
 * it around only the pages that use parallax: with `prewarm`, every page under it downloads the engine.
 * @see Grid, Pivot, Chart, useDataset, useView
 *
 * @example
 * ```tsx
 * import { ParallaxProvider } from "@basis/ui/analytics";
 *
 * <ParallaxProvider prewarm>
 *   <p>The pages that show a grid, a pivot or a chart.</p>
 * </ParallaxProvider>;
 * ```
 */
function ParallaxProvider({
  worker = packagedWorker,
  prewarm = false,
  children,
}: ParallaxProviderProps): ReactNode {
  // A new worker source starts a new engine; the old one ends below, freeing its memory.
  // A Node DOM, as a test's, has no Web Worker: its engine never starts, and its datasets wait as loading.
  const client = useMemo(
    () => new ParallaxClient(worker, { inert: typeof Worker === "undefined" }),
    [worker],
  );
  const watcher = pageWatcher(document);
  const page = useSyncExternalStore(watcher.subscribe, watcher.getSnapshot);
  useEffect(
    () => (): void => {
      client.close();
    },
    [client],
  );
  useEffect(() => {
    if (prewarm) {
      client.prewarm();
    }
  }, [client, prewarm]);
  useSessionChanges(client);
  // Before any layout effect, so a canvas that reads its tokens on mount finds them declared.
  useInsertionEffect(() => {
    installTokenStyles(document);
  }, []);
  return (
    <ParallaxClientContext value={client}>
      <PageStateContext value={page}>{children}</PageStateContext>
    </ParallaxClientContext>
  );
}

export { ParallaxProvider };
export type { ParallaxProviderProps };
