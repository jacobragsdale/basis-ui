/* What `ParallaxProvider` gives the components and hooks inside it: the page's engine. */

import { createContext, use } from "react";

import type { ParallaxClient } from "#engine/client.ts";

const ParallaxClientContext = createContext<ParallaxClient | null>(null);

/** The page's engine, from the nearest `ParallaxProvider`. Throws without one. */
function useParallaxClient(): ParallaxClient {
  const client = use(ParallaxClientContext);
  if (client === null) {
    throw new Error(
      "Parallax's hooks and components need a ParallaxProvider above them; wrap the app, or the part that shows parallax, in <ParallaxProvider worker={...}>.",
    );
  }
  return client;
}

export { ParallaxClientContext, useParallaxClient };
