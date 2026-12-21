/* `@basis/ui/preset`: shared Vite+ configuration for basis-ui apps.
 *
 *   export default defineConfig({ ...basisPreset(), plugins: basisPlugins(), test: await basisTest() });
 */

import { fileURLToPath } from "node:url";

import { lazyPlugins } from "vite-plus";
import type { Plugin, PluginOption, ViteUserConfig } from "vite-plus";
import type { OxlintConfig } from "vite-plus/lint";

import { withCompilerFixes } from "./compiler-fixes.ts";
import { headScriptPlugin } from "./head-script.ts";
import { lint } from "./lint.ts";
import { precompressPlugin } from "./precompress.ts";
import { scriptArgument } from "./task-command.ts";
import { fixturesSetup, warningCommands, warningSetup } from "./test-setup.ts";
import { requireMonaco, uiOptimizeDepsPlugin, usesAnalytics, usesEditor } from "./ui-optimize.ts";

type Task = NonNullable<NonNullable<ViteUserConfig["run"]>["tasks"]>[string];

interface BasisPreset extends ViteUserConfig {
  readonly fmt: NonNullable<ViteUserConfig["fmt"]>;
  readonly lint: OxlintConfig;
  readonly staged: Readonly<Record<string, string>>;
}

const clientScript = fileURLToPath(
  new URL(import.meta.url.endsWith(".ts") ? "client.ts" : "client.mjs", import.meta.url),
);

function clientTask(verb: "check" | "pull"): Task {
  return { cache: false, command: `node ${scriptArgument(clientScript)} ${verb}` };
}

function liveApi(): string | undefined {
  const target = process.env["BASIS_API_URL"];
  return target === undefined || target === "" ? undefined : target;
}

function apiProxy(): Pick<ViteUserConfig, "server"> {
  const target = liveApi();
  if (target === undefined) {
    return {};
  }
  return {
    server: {
      proxy: {
        "/api": { changeOrigin: true, rewrite: (url) => url.replace(/^\/api/u, ""), target },
      },
    },
  };
}

/** Kept as an empty/loose options bag for backwards compatibility with callers passing `{ budget }`. */
interface BasisPresetOptions {
  readonly budget?: Readonly<Record<string, unknown>> | undefined;
}

function basisPreset(_options: BasisPresetOptions = {}): BasisPreset {
  return {
    ...apiProxy(),
    fmt: {
      ignorePatterns: ["**/src/api/generated/**", "openapi.json"],
    },
    lint,
    run: {
      tasks: {
        "client-check": clientTask("check"),
        "client-pull": clientTask("pull"),
      },
    },
    staged: { "*": "vp check --fix" },
  };
}

const parallaxDependencies = [
  "apache-arrow",
  "@bufbuild/protobuf",
  "@bufbuild/protobuf/codegenv2",
  "cn",
  "zod",
];

function parallaxWorkerPlugin(): Plugin {
  return {
    config: (config) =>
      usesAnalytics(config.root ?? process.cwd())
        ? {
            optimizeDeps: {
              exclude: ["@basis/ui/analytics"],
              include: parallaxDependencies.map((name) => `@basis/ui > ${name}`),
            },
          }
        : {},
    name: "basis:parallax-worker",
  };
}

const editorDependencies = [
  "dompurify",
  "highlight.js/lib/common",
  "marked",
  // Base UI's CommonJS dependencies, which a browser cannot import as they are.
  "@base-ui/react > use-sync-external-store/shim",
  "@base-ui/react > use-sync-external-store/shim/with-selector",
];

/** Keeps the editor out of the optimizer, which cannot bundle its workers, and pre-bundles what it imports. */
function editorWorkerPlugin(): Plugin {
  return {
    config: (config) => {
      if (!usesEditor(config.root ?? process.cwd())) {
        return {};
      }
      requireMonaco();
      return {
        optimizeDeps: {
          exclude: ["@basis/ui/editor", "monaco-editor"],
          include: editorDependencies.map((name) => `@basis/ui > ${name}`),
        },
      };
    },
    name: "basis:editor-worker",
  };
}

const reactExclude = [
  /[/\\]node_modules[/\\]/u,
  /[/\\]dist[/\\]/u,
  /[/\\]packages[/\\]ui[/\\]analytics[/\\]/u,
];

const babelExclude = [
  /[/\\]node_modules[/\\]|^\0rolldown\/runtime\.js$/u,
  /[/\\]dist[/\\]/u,
  /[/\\]packages[/\\]ui[/\\]analytics[/\\]/u,
];

function basisPlugins(): PluginOption[] {
  return (
    lazyPlugins(async () => {
      const [
        { default: react, reactCompilerPreset },
        { default: babel },
        { default: tailwindcss },
        { msw },
        { fixtureModePlugin },
        { fixtureBuildPlugin },
        { testDependenciesPlugin },
      ] = await Promise.all([
        import("@vitejs/plugin-react"),
        import("@rolldown/plugin-babel"),
        import("@tailwindcss/vite"),
        import("msw/vite"),
        import("./fixture-mode.ts"),
        import("./fixture-build.ts"),
        import("./test-dependencies.ts"),
      ]);
      return [
        headScriptPlugin(),
        react({ exclude: reactExclude }),
        withCompilerFixes(
          await babel({
            exclude: babelExclude,
            presets: [reactCompilerPreset({ panicThreshold: "all_errors" })],
          }),
        ),
        tailwindcss(),
        { ...msw({ mode: "worker-only" }), apply: "serve" },
        fixtureModePlugin({ liveApi: liveApi() }),
        fixtureBuildPlugin(),
        testDependenciesPlugin(),
        uiOptimizeDepsPlugin(),
        parallaxWorkerPlugin(),
        editorWorkerPlugin(),
        precompressPlugin(),
      ];
    }) ?? []
  );
}

const browserOnlyTests = "**/*.browser.test.{ts,tsx}";
const browserTestTimeout = 15_000;

interface BasisTestOptions {
  readonly browser?: boolean;
}

async function basisTest({
  browser = process.env["BASIS_TEST_DOM"] !== "node",
}: BasisTestOptions = {}): Promise<NonNullable<ViteUserConfig["test"]>> {
  const setupFiles = [fixturesSetup, warningSetup(browser)];
  if (!browser) {
    const { configDefaults } = await import("vite-plus/test/config");
    return {
      environment: "happy-dom",
      exclude: [...configDefaults.exclude, browserOnlyTests],
      setupFiles,
      testTimeout: browserTestTimeout,
    };
  }
  const { playwright } = await import("vite-plus/test/browser-playwright");
  return {
    setupFiles,
    browser: {
      commands: warningCommands,
      enabled: true,
      headless: true,
      instances: [{ browser: "chromium" }],
      provider: playwright(),
      viewport: { height: 720, width: 1280 },
    },
  };
}

export { basisPlugins, basisPreset, basisTest };
export type { BasisPreset, BasisPresetOptions, BasisTestOptions };
