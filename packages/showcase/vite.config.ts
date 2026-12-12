import { basisPlugins, basisPreset, basisTest } from "@basis/ui/preset";
import { defineConfig } from "vite-plus";

export default defineConfig({
  ...basisPreset({
    // What each route may load, in kilobytes gzipped, which `vp run budget` holds the build to: what each loaded,
    // signed in. The worker fetches 1,544 kB of WebAssembly. Routes outside the data layout allow none.
    budget: {
      "/": { css: 33, js: 510, wasm: 1600 },
      "/blotter": { css: 33, js: 550, wasm: 1600 },
      "/book": { css: 33, js: 330 },
      "/bonds/ATL000A02": { css: 33, js: 320 },
      "/curves": { css: 33, js: 500, wasm: 1600 },
      "/import": { css: 33, js: 320 },
      "/pnl-explain": { css: 33, js: 500, wasm: 1600 },
      "/positions": { css: 33, js: 500, wasm: 1600 },
      "/probe": { css: 33, js: 500, wasm: 1600 },
      "/relative-value": { css: 33, js: 500, wasm: 1600 },
    },
  }),
  plugins: basisPlugins(),
  test: await basisTest(),
});
