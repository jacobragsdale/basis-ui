import { basisPlugins, basisPreset, basisTest } from "@basis/ui/preset";
import { defineConfig } from "vite-plus";

export default defineConfig({
  ...basisPreset({
    // What each route may load, in kilobytes gzipped, which `vp run budget` holds the build to: what each loaded,
    // signed in, on 2026-12-05, and a little more. The shell and the generated client's schemas are about 300;
    // parallax adds about 190, as on the bond page, whose cash-flow grid is parallax's.
    budget: {
      "/": { css: 33, js: 510 },
      "/blotter": { css: 33, js: 550 },
      "/book": { css: 33, js: 330 },
      "/bonds/ATL000A02": { css: 33, js: 530 },
      "/curves": { css: 33, js: 500 },
      "/import": { css: 33, js: 320 },
      "/pnl-explain": { css: 33, js: 500 },
      "/positions": { css: 33, js: 500 },
      "/probe": { css: 33, js: 500 },
      "/relative-value": { css: 33, js: 500 },
    },
  }),
  plugins: basisPlugins(),
  test: await basisTest(),
});
