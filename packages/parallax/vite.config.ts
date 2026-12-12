import babel from "@rolldown/plugin-babel";
import { basisPlugins, basisTest } from "@basis/ui/preset";
import { playwright } from "vite-plus/test/browser-playwright";
import { reactCompilerPreset } from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vite-plus";

// The Rust the engine is built from: the wasm task runs again only when one of these changes.
const rust = [
  "crates/**",
  "Cargo.toml",
  "Cargo.lock",
  "rust-toolchain.toml",
  ".cargo/config.toml",
  "scripts/build-wasm.ts",
];

/** The browser tests' setup: Chromium, as `@basis/ui`'s preset runs it. */
const browserTest = await basisTest();

/**
 * The canvas's device-pixel tests, the scroll's copy that needs whole device pixels, the cells a selection repaints, and
 * the rows of a scroll scaled past a million, again at the ratios of a Windows desktop scaled to 125 % and 150 %, as the firm's
 * Citrix desktops are. Chromium starts at the ratio: emulating one, as Playwright's `deviceScaleFactor` or CDP's
 * `Emulation.setDeviceMetricsOverride` does alone, changes `devicePixelRatio` but not the device pixels a box covers,
 * so `devicePixelContentBoxSize` still reports CSS pixels. The context's `deviceScaleFactor` is set to the same ratio,
 * since the viewport Playwright sets would otherwise emulate 1.
 */
const windows125 = 1.25;
const windows150 = 1.5;
const scaledTests = [windows125, windows150].map((ratio) => ({
  extends: true,
  test: {
    ...browserTest,
    browser: {
      ...browserTest.browser,
      instances: [{ browser: "chromium" as const }],
      provider: playwright({
        contextOptions: { deviceScaleFactor: ratio },
        launchOptions: { args: [`--force-device-scale-factor=${String(ratio)}`] },
      }),
    },
    include: [
      "tests/browser/device-pixels.test.tsx",
      "tests/browser/paint-cost.test.ts",
      "tests/browser/scaled-rows.test.tsx",
      "tests/browser/scroll-copy.test.ts",
    ],
    name: `browser at ${String(ratio)}`,
  },
}));

export default defineConfig({
  pack: {
    dts: {
      generator: "tsgo",
    },
    entry: ["src/index.ts", "src/internals.ts", "src/worker.ts"],
    /* The worker's bundle loads the engine from beside itself, where wasm-bindgen's glue looks for it, so an app's
     * bundler finds it as an asset of the worker. */
    copy: [{ from: "wasm/parallax_wasm_bg.wasm", to: "dist" }],
    plugins: [
      /* The built package starts the worker shipped beside it; its source, which the harnesses build, has none, and
       * Vite would fail to bundle a worker URL that finds nothing. */
      {
        name: "parallax:packaged-worker",
        resolveId: (source: string): string | null =>
          source === "#engine/packaged-worker.ts"
            ? fileURLToPath(new URL("src/engine/packaged-worker.build.ts", import.meta.url))
            : null,
      },
      // The React Compiler, as `@basis/ui` builds with it: a hook that breaks the rules of React fails the build.
      babel({
        presets: [
          reactCompilerPreset({
            environment: { enableResetCacheOnSourceFileChanges: false },
            panicThreshold: "all_errors",
          }),
        ],
      }),
    ],
  },
  plugins: basisPlugins(),
  run: {
    tasks: {
      /* The scale harness (tests/perf/bench.ts): trades and positions at 150,000, 1,000,000 and 2,000,000 rows in
       * headless Chromium, plain and under a CPU quota, against tests/perf/budgets.json. Arguments go to the bench,
       * such as --sizes 150000 --modes plain. Never cached: it measures this machine as it is now. */
      prototype: {
        cache: false,
        command: ["vp build tests/perf/harness --mode typescript", "node tests/perf/preview.ts"],
        dependsOn: ["@basis/ui#build"],
      },
      bench: { cache: false, command: "node tests/perf/bench.ts", dependsOn: ["build"] },
      build: {
        cache: false,
        command: ["vp pack", "node scripts/stage-analytics.ts"],
        dependsOn: ["wasm", "@basis/ui#build"],
      },
      // The charts' end-to-end specs, in the pinned Playwright image (tests/e2e/charts/run.ts); never cached, as they drive
      // a browser against a build of the harness.
      "charts-e2e": { cache: false, command: "node tests/e2e/charts/run.ts", dependsOn: ["wasm"] },
      /* The grid's end-to-end specs, in the pinned Playwright image, against the harness: Docker and the Rust toolchain
       * are needed. Arguments go to Playwright, such as spec names or --update-snapshots. It is never cached, so it sees
       * the whole environment, such as PARALLAX_PREBUILT and CARGO_TARGET_DIR. */
      "grid-e2e": { cache: false, command: "bash tests/e2e/grid/in-image.sh", dependsOn: ["wasm"] },
      /* The pivot's end-to-end specs, the same way against a harness of its own: its settings, menus, filters, the
       * rows behind a value, links and screenshots. */
      "pivot-e2e": {
        cache: false,
        command: "bash tests/e2e/pivot/in-image.sh",
        dependsOn: ["wasm"],
      },
      /* The protocol's TypeScript, src/proto/parallax_pb.ts, generated by buf with protoc-gen-es from the .proto the
       * Rust compiles. It is committed, and CI fails when this task changes it. */
      proto: {
        cache: {
          input: ["crates/parallax-protocol/proto/**", "buf.gen.yaml"],
          output: ["src/proto/**"],
        },
        command: "buf generate",
      },
      // The browser tests run the built worker too, as an app gets it.
      test: { command: "vp test", dependsOn: ["build"] },
      wasm: {
        cache: {
          // What changes the module, and where cargo and rustup keep their files, which tasks otherwise never see.
          env: ["CARGO_BUILD_JOBS", "RUSTFLAGS"],
          input: rust,
          output: ["wasm/**"],
          untrackedEnv: ["CARGO_HOME", "CARGO_TARGET_DIR", "RUSTUP_HOME", "RUSTUP_TOOLCHAIN"],
        },
        command: "node scripts/build-wasm.ts",
      },
    },
  },
  test: {
    projects: [
      // The core's logic, in Node.
      { extends: true, test: { include: ["tests/unit/**/*.test.ts"], name: "unit" } },
      // The engine's real worker, the theme's CSS and the React layer, in Chromium.
      {
        extends: true,
        test: {
          include: ["tests/browser/**/*.test.{ts,tsx}"],
          name: "browser",
          ...browserTest,
        },
      },
      // Without a browser, as BASIS_TEST_DOM=node asks, there is no ratio to start one at.
      ...(browserTest.browser === undefined ? [] : scaledTests),
    ],
  },
});
