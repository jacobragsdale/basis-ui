import { basisPlugins, basisPreset, basisTest } from "@basis/ui/preset";
import { defineConfig } from "vite-plus";

export default defineConfig({
  // What each route may load, in kilobytes gzipped, which `vp run budget` holds the build to.
  ...basisPreset({
    budget: {
      "/": { css: 35, js: 270 },
      "/bonds": { css: 35, js: 310 },
      "/desks": { css: 35, js: 310 },
      "/trades": { css: 35, js: 360 },
      "/trades/1004": { css: 35, js: 320 },
    },
  }),
  plugins: basisPlugins(),
  test: await basisTest(),
});
