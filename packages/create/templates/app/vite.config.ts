import { basisPlugins, basisPreset, basisTest } from "@basis/ui/preset";
import { defineConfig } from "vite-plus";

export default defineConfig({
  // What each route may load, in kilobytes gzipped, which `vp run budget` holds the build to.
  ...basisPreset({
    budget: {
      "/": { css: 30, js: 255 },
      "/bonds/US91282CRF04": { css: 30, js: 265 },
      "/conventions": { css: 30, js: 260 },
    },
  }),
  plugins: basisPlugins(),
  test: await basisTest(),
});
