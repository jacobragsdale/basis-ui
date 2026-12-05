import { basisPlugins, basisPreset, basisTest } from "@basis/ui/preset";
import { defineConfig } from "vite-plus";

export default defineConfig({
  // What each route may load, in kilobytes gzipped, which `vp run budget` holds the build to.
  ...basisPreset({
    budget: {
      "/": { css: 35, js: 250 },
      "/bonds": { css: 35, js: 260 },
      "/desks": { css: 35, js: 260 },
      "/bonds/91282CJL6": { css: 35, js: 260 },
      "/trades": { css: 35, js: 280 },
    },
  }),
  plugins: basisPlugins(),
  test: await basisTest(),
});
