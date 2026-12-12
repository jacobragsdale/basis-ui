// The example is built the way an app is: the preset's checks and tasks, its plugins, and its browser tests.
import { basisPlugins, basisPreset, basisTest } from "@basis/ui/preset";
import { defineConfig } from "vite-plus";

export default defineConfig({
  // Every page is in the one chunk, about 376 kB gzipped, so each route loads it all; the routes the budget does not
  // name are held to `/`'s, the largest it gives.
  ...basisPreset({ budget: { "/": { css: 32, js: 390 } } }),
  plugins: basisPlugins(),
  test: await basisTest(),
});
