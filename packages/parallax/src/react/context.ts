/* What `ParallaxProvider` gives the components and hooks inside it: the page's engine, and the page's state, whose every
 * change may change the tokens they draw with. */

import { createContext, use } from "react";

import type { ParallaxClient } from "#engine/client.ts";
import type { PageState } from "#theme/page.ts";

const ParallaxClientContext = createContext<ParallaxClient | null>(null);
const PageStateContext = createContext<PageState | null>(null);

const missingProvider =
  "Parallax's hooks and components need a ParallaxProvider above them; wrap the app, or the part that shows parallax, in <ParallaxProvider worker={...}>.";

/** The page's engine, from the nearest `ParallaxProvider`. Throws without one. */
function useParallaxClient(): ParallaxClient {
  const client = use(ParallaxClientContext);
  if (client === null) {
    throw new Error(missingProvider);
  }
  return client;
}

/** The page's state from the nearest `ParallaxProvider`, a new object on each change. Throws without one. */
function usePageState(): PageState {
  const state = use(PageStateContext);
  if (state === null) {
    throw new Error(missingProvider);
  }
  return state;
}

export { ParallaxClientContext, PageStateContext, useParallaxClient, usePageState };
