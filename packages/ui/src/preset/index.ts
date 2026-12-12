/* `@basis/ui/preset`: what a basis-ui repo's `vite.config.ts` is made of. An app's whole configuration is
 *
 *   export default defineConfig({ ...basisPreset(), plugins: basisPlugins(), test: basisTest() });
 *
 * so every UI repo checks, builds and tests the same way, and an upgrade of `@basis/ui` changes all of them at once. */

import { fileURLToPath } from "node:url";

import { lazyPlugins } from "vite-plus";
import type { Plugin, PluginOption, ViteUserConfig } from "vite-plus";
import type { OxlintConfig } from "vite-plus/lint";

import { budgetArgs } from "./budget-options.ts";
import type { Budget } from "./budget-options.ts";
import { withCompilerFixes } from "./compiler-fixes.ts";
import { devCompressPlugin } from "./dev-compress.ts";
import { headScriptPlugin } from "./head-script.ts";
import { installedManifest } from "./installed.ts";
import { precompressPlugin } from "./precompress.ts";
import { lint } from "./lint.ts";
import { scriptArgument } from "./task-command.ts";
import { fixturesSetup, warningCommands, warningSetup } from "./test-setup.ts";
import { uiOptimizeDepsPlugin, usesAnalytics } from "./ui-optimize.ts";

type Task = NonNullable<NonNullable<ViteUserConfig["run"]>["tasks"]>[string];

/** What `basisPreset()` returns. Its `fmt`, `lint` and `staged` are always set, so a repo can spread them to add its
 * own. */
interface BasisPreset extends ViteUserConfig {
  readonly fmt: NonNullable<ViteUserConfig["fmt"]>;
  readonly lint: OxlintConfig;
  readonly staged: Readonly<Record<string, string>>;
}

/** The client tasks' script, beside this module: TypeScript in basis-ui's own workspace, JavaScript once built, since
 * Node runs no TypeScript from node_modules. */
const clientScript = fileURLToPath(
  new URL(import.meta.url.endsWith(".ts") ? "client.ts" : "client.mjs", import.meta.url),
);

/** The shot task's script, beside this module, as the client tasks' is. */
const shotScript = fileURLToPath(
  new URL(import.meta.url.endsWith(".ts") ? "shot.ts" : "shot.mjs", import.meta.url),
);

/** The framework tasks' script, beside this module, as the client tasks' is: src/preset/tasks.ts says what each does. */
const tasksScript = fileURLToPath(
  new URL(import.meta.url.endsWith(".ts") ? "tasks.ts" : "tasks.mjs", import.meta.url),
);

/** A framework task, never cached, since each reads the repo, git or the machine as they are now. Its script is named
 * by its short path through the app's node_modules where it can be (task-command.ts), since Vite+ echoes the command
 * before every task's output. */
function frameworkTask(name: string): Task {
  return { cache: false, command: `node ${scriptArgument(tasksScript)} ${name}` };
}

/** A client task: `pull` or `check`, as src/preset/client.ts describes them. Neither is cached, since `pull` reads a
 * repo or a network and `check` must compare the files as they are. */
function clientTask(verb: "check" | "pull"): Task {
  return { cache: false, command: `node ${scriptArgument(clientScript)} ${verb}` };
}

/** The live API `vp dev` calls, from `BASIS_API_URL`, such as `http://127.0.0.1:8000`, or `undefined` for fixture
 * mode. */
function liveApi(): string | undefined {
  const target = process.env["BASIS_API_URL"];
  return target === undefined || target === "" ? undefined : target;
}

/** With `BASIS_API_URL` set, `vp dev` sends `/api` to that API with the prefix removed, as the ingress does, so the app
 * runs against a live API on the desktop, and fixture mode is off; without it, nothing is proxied. */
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

interface BasisPresetOptions {
  /** What opening each route may load, in kilobytes gzipped, which `vp run budget` holds the build to, such as
   * `{ "/": { css: 25, js: 180 } }`. */
  readonly budget?: Budget | undefined;
}

/** `vp run budget`: the build, then each route's weight against its budget (budget.ts). */
function budgetTask(budget: Budget): Task {
  const routes = budgetArgs(budget).map((arg) => `"${arg}"`);
  return {
    cache: false,
    command: ["vp build", `node ${scriptArgument(tasksScript)} budget ${routes.join(" ")}`],
  };
}

/** `vp run verify`, every check of the app in one verdict (verify.ts), which weighs the routes of `budget`; or
 * `check-full`, its former name, which says so and runs it. Whatever follows `vp run verify` is appended. */
function verifyTask(name: "check-full" | "verify", budget: Budget): Task {
  const routes = budgetArgs(budget).map((arg) => ` --budget "${arg}"`);
  return {
    cache: false,
    command: `node ${scriptArgument(tasksScript)} ${name}${routes.join("")}`,
  };
}

/** The checks, formatting, staged-file checks and tasks every UI repo shares, and the proxy to a live API. */
function basisPreset({ budget = {} }: BasisPresetOptions = {}): BasisPreset {
  return {
    ...apiProxy(),
    fmt: {
      // The generated client is never formatted, and the API's document is a copy, rewritten by `vp run client-pull`.
      ignorePatterns: ["**/src/api/generated/**", "openapi.json"],
    },
    lint,
    run: {
      tasks: {
        budget: budgetTask(budget),
        "check-full": verifyTask("check-full", budget),
        "client-check": clientTask("check"),
        "client-pull": clientTask("pull"),
        // Stops the vp dev the app recorded running, by its process id (dev-stop.ts).
        "dev-stop": frameworkTask("dev-stop"),
        docs: frameworkTask("docs"),
        doctor: frameworkTask("doctor"),
        fixtures: frameworkTask("fixtures"),
        new: frameworkTask("new"),
        review: frameworkTask("review"),
        // Never cached: it pictures the app as it is now. src/preset/shot.ts says what it writes.
        shot: { cache: false, command: `node ${scriptArgument(shotScript)}` },
        sync: frameworkTask("sync"),
        upgrade: frameworkTask("upgrade"),
        verify: verifyTask("verify", budget),
      },
    },
    staged: { "*": "vp check --fix" },
  };
}

/** What `@basis/ui/analytics` imports from outside the workspace's own packages, which Vite pre-bundles for it. */
const parallaxDependencies = [
  "apache-arrow",
  "@bufbuild/protobuf",
  "@bufbuild/protobuf/codegenv2",
  "cn",
  "zod",
];

/** Whether the app uses the analytics entry or its compatibility package. */
function hasParallax(root: string): boolean {
  return installedManifest(root, "@basis/parallax") !== undefined || usesAnalytics(root);
}

/** `@basis/ui/analytics` starts its engine's worker from a URL beside its own code. Vite's dependency optimizer would
 * bundle the package elsewhere, where that URL finds nothing in `vp dev`; left out of the optimizer, the package is
 * served from where it is installed, and its worker beside it. A build bundles the worker either way. Its own
 * dependencies are pre-bundled through it, so Vite does not find them mid-run and reload the page, or the tests. */
function parallaxWorkerPlugin(): Plugin {
  return {
    config: (config) =>
      hasParallax(config.root ?? process.cwd())
        ? {
            optimizeDeps: {
              exclude: ["@basis/ui/analytics", "@basis/parallax"],
              include: parallaxDependencies.map((name) => `@basis/ui > ${name}`),
            },
          }
        : {},
    name: "basis:parallax-worker",
  };
}

/** Files React Fast Refresh skips: installed dependencies and prebuilt `dist/` outputs. */
const reactExclude = [
  /[/\\]node_modules[/\\]/u,
  /[/\\]dist[/\\]/u,
  /[/\\]packages[/\\]ui[/\\]analytics[/\\]/u,
];

/** Files Babel skips: installed dependencies, Rolldown's virtual runtime, and prebuilt package outputs under `dist/`,
 * such as linked workspace builds of `@basis/ui` and `@basis/ui/analytics`, which `vp pack` already ran React Compiler on. */
const babelExclude = [
  /[/\\]node_modules[/\\]|^\0rolldown\/runtime\.js$/u,
  /[/\\]dist[/\\]/u,
  /[/\\]packages[/\\]ui[/\\]analytics[/\\]/u,
];

/** React with the React Compiler, which fails the build on any component it cannot optimize, Tailwind, the head
 * script that applies the stored mode, density, motion and theme before the first paint, written into the app's index.html, and, in
 * `vp dev` and `vp test` only, MSW's service worker at `/mockServiceWorker.js`, so tests serve the generated client's
 * handlers; in `vp dev`, a port of the app's own and fixture mode (fixture-mode.ts), and in `vp build --mode fixtures`
 * a static build in fixture mode (fixture-build.ts); in `vp test`, every dependency of
 * the app's modules is pre-bundled before the tests start, again whenever a module first imports one
 * (test-dependencies.ts). They load only when a command needs them, so `vp lint` and
 * `vp fmt` stay fast. */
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
        devCompressPlugin(),
        react({ exclude: reactExclude }),
        withCompilerFixes(
          await babel({
            exclude: babelExclude,
            presets: [reactCompilerPreset({ panicThreshold: "all_errors" })],
          }),
        ),
        tailwindcss(),
        // Worker-only: a test starts the worker itself, and fixture mode's script does in vp dev; no build carries it.
        { ...msw({ mode: "worker-only" }), apply: "serve" },
        fixtureModePlugin({ liveApi: liveApi() }),
        fixtureBuildPlugin(),
        testDependenciesPlugin(),
        uiOptimizeDepsPlugin(),
        parallaxWorkerPlugin(),
        precompressPlugin(),
      ];
    }) ?? []
  );
}

/** Tests that need a real browser, for layout, focus or pixels, and may use Vitest's browser API; every other test is
 * written with `@basis/ui/testing`, which runs in both. */
const browserOnlyTests = "**/*.browser.test.{ts,tsx}";

/** Vitest's limit for one test when it runs in a browser, in milliseconds. */
const browserTestTimeout = 15_000;

interface BasisTestOptions {
  /** Run in headless Chromium, as the screenshots and the desktops do: yes unless set, or unless the environment
   * variable `BASIS_TEST_DOM` is `node`. Without a browser, tests run in a Node DOM (happy-dom), and the
   * `*.browser.test.ts` and `*.browser.test.tsx` files, which need one, are left out. */
  readonly browser?: boolean;
}

/** Vitest in a real browser, headless Chromium through Playwright, or, with `browser: false` or `BASIS_TEST_DOM=node`,
 * in a Node DOM, for a machine with no Chromium. Either way each test file first runs the setup that gives
 * `checkRoutes` the app's fixtures, and the one that sends a `WARNING` line to the terminal, where an agent sees it on
 * a passing run whatever the reporter. */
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
      // Vitest's limit for a test in a browser, in place of its 5 s for Node, so a test has the same time either way.
      testTimeout: browserTestTimeout,
    };
  }
  const { playwright } = await import("vite-plus/test/browser-playwright");
  return {
    setupFiles,
    browser: {
      // A WARNING line from @basis/ui/testing, written to the terminal by Vitest's own process.
      commands: warningCommands,
      enabled: true,
      headless: true,
      instances: [{ browser: "chromium" }],
      provider: playwright(),
      // A desktop, as the firm's users have, so the shell lays out as it does for them, its sidebar open.
      viewport: { height: 720, width: 1280 },
    },
  };
}

export { basisPlugins, basisPreset, basisTest };
export type { BasisPreset, BasisPresetOptions, BasisTestOptions };
export type { Budget, RouteBudget } from "./budget-options.ts";
export type { VerifyError, VerifyReport, VerifyStage } from "./verify-report.ts";
export type { ShotEntry, ShotFiles, ShotProblem, ShotReport } from "./shot-report.ts";
