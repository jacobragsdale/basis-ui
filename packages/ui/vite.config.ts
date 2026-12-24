import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

const browserEnabled = process.env["BASIS_TEST_DOM"] !== "node";
const testBabelExclude = [/[/\\]node_modules[/\\]|^\0rolldown\/runtime\.js$/u, /[/\\]dist[/\\]/u];

function testCompilerPlugin() {
  return babel({
    exclude: testBabelExclude,
    presets: [reactCompilerPreset({ panicThreshold: "all_errors" })],
  });
}

export default defineConfig({
  run: {
    tasks: {
      "check-install": {
        cache: false,
        command: "node scripts/check-install.ts",
        dependsOn: ["build"],
      },
      "check-pack": {
        cache: false,
        command: "node scripts/check-pack.ts",
        dependsOn: ["build"],
      },
    },
  },
  pack: {
    /* One module out for each module in, so an app's bundler drops every component it does not import: the package's
     * `sideEffects` names only its stylesheets, and `cva` is declared free of side effects. Bundled into one
     * module, an app of one card paid for the whole library. */
    unbundle: true,
    dts: {
      generator: "tsgo",
    },
    entry: [
      "src/index.ts",
      "src/preset/index.ts",
      "src/preset/orval.ts",
      "src/preset/client.ts",
      // Oxlint loads the preset's lint plugin by its path, so it is a module of its own.
      "src/preset/lint-plugin.ts",
      "src/editor/index.ts",
      // Keep the module workers beside monaco.mjs for Vite's new Worker(new URL(...)) transform.
      "src/editor/editor.worker.mjs",
      "src/editor/json.worker.mjs",
      "src/fixtures/index.ts",
      "src/markdown/index.ts",
      "src/numbers/index.ts",
      "src/utils/index.ts",
      "src/testing/index.ts",
      // basisTest() runs them by their paths before each test file.
      "src/testing/fixtures-setup.ts",
      "src/testing/warning-setup.ts",
      "src/testing/browser-warning-setup.ts",
    ],
    // The fixture-mode plugin makes virtual:basis/* in an app's vp test.
    deps: { neverBundle: [/^virtual:basis\//u] },
    /* The React Compiler, as `basisPlugins()` applies it to an app: a component that breaks the rules of React fails
     * the package's build rather than shipping unoptimized. `vp pack` runs with NODE_ENV=development, which would
     * otherwise add the compiler's hot-reload checks to the published code. */
    plugins: [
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
  test: {
    projects: [
      {
        plugins: [react(), testCompilerPlugin()],
        test: {
          exclude: ["tests/**/*.browser.test.{ts,tsx}"],
          include: ["tests/**/*.test.{ts,tsx}"],
          name: "unit",
        },
      },
      ...(browserEnabled
        ? [
            {
              optimizeDeps: {
                exclude: ["monaco-editor"],
                include: ["dompurify", "highlight.js/lib/common", "marked", "mermaid"],
              },
              plugins: [react(), testCompilerPlugin(), tailwindcss()],
              test: {
                browser: {
                  enabled: true,
                  headless: true,
                  instances: [{ browser: "chromium" as const }],
                  provider: playwright(),
                  viewport: { height: 720, width: 1280 },
                },
                include: ["tests/**/*.browser.test.{ts,tsx}"],
                name: "browser",
                testTimeout: 30_000,
              },
            },
          ]
        : []),
    ],
  },
});
