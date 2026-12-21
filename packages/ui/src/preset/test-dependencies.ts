/* In `vp test`, the dependencies Vite pre-bundles before the browser tests start: every package the app's own modules
 * import, crawled and named.
 *
 * Vite keeps what it pre-bundled in node_modules/.vite and reuses it while the lockfile and the configuration's hash
 * stay as they were, without crawling the app again. So a page that first imports a package the app has installed,
 * such as @tanstack/react-form for a form, or a module of @basis/ui's no page imported before, such as
 * `@basis/ui/markdown`, is found only when a test loads that page. Vite then bundles every dependency again, under a new
 * hash, and reloads the test's page while the tests run: the modules loaded before the reload keep the old React, those
 * loaded after take the new one, and the first hook of the new page fails with `Cannot read properties of null
 * (reading 'useId')`. The next run passes, on the cache that run left. Named in `optimizeDeps.include`, the app's
 * imports are part of the configuration's hash, so a new one makes Vite bundle them all before the tests start, and
 * read from the app's modules, the list never needs keeping. */

import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";

import { parseSync } from "vite-plus";
import type { Plugin } from "vite-plus";

import { filesUnder } from "./files.ts";

/** The modules Vite crawls for dependencies in `vp test`, besides the test files Vitest names: every module of the
 * app's own. */
const appModules = "src/**/*.{ts,tsx}";

/** The packages an app imports that are never pre-bundled: Vitest's own and MSW, which Vitest keeps out of the
 * optimizer, and `@basis/parallax`, which `basis:parallax-worker` keeps out so that its worker stays beside it. */
const neverBundled: ReadonlySet<string> = new Set([
  "@basis/parallax",
  "msw",
  "vite-plus",
  "vitest",
]);

/** The scopes whose packages are never pre-bundled: Vitest's browser modules, which it makes for each run. */
const neverBundledScopes = ["@vitest/"];

/** A specifier that names a package or a module of one, such as `react-dom/client`: not a relative path, an
 * absolute one, a subpath import such as `#api/client.ts`, or a URL or virtual module such as `node:fs`. */
const bare = /^(?:@[\da-z][\w.-]*\/)?[\da-z][\w.-]*(?:\/[^\s:?]*)?$/iu;

/** A module of a package that is not a script, such as `@basis/ui/styles.css`, which the optimizer does not bundle. */
const asset = /\/[^/]*\.(?!(?:[cm]?js|jsx?|tsx?)$)[\da-z]+$/iu;

/** The package a bare specifier names, as `@basis/ui` for `@basis/ui/numbers`. */
function packageOf(specifier: string): string {
  const parts = specifier.split("/");
  return parts.slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
}

/** The specifiers a module imports a value from: each `import` with a value or for its effect, each `export ... from`
 * that is not a type's, and each `import()` of a string. A type's import is gone once the module is compiled. */
function importsOf(file: string, text: string): readonly string[] {
  const { module } = parseSync(file, text);
  const imported = module.staticImports
    .filter(({ entries }) => entries.length === 0 || entries.some(({ isType }) => !isType))
    .map(({ moduleRequest }) => moduleRequest.value);
  const exported = module.staticExports.flatMap(({ entries }) =>
    entries.flatMap(({ isType, moduleRequest }) =>
      isType || moduleRequest === null ? [] : [moduleRequest.value],
    ),
  );
  const loaded = module.dynamicImports.flatMap(({ moduleRequest }) => {
    const written = text.slice(moduleRequest.start, moduleRequest.end);
    const literal = /^(?<quote>["'`])(?<specifier>[^"$'`]*)\k<quote>$/u.exec(written);
    return literal?.groups?.["specifier"] ?? [];
  });
  return [...imported, ...exported, ...loaded];
}

/** Whether `name` is installed in the app's node_modules from a registry or a tarball, as Vite pre-bundles a package:
 * not linked from a folder outside node_modules, as a workspace's own package is, which Vite serves as source. */
function installedPackage(root: string, name: string): boolean {
  try {
    return realpathSync(path.join(root, "node_modules", name))
      .split(path.sep)
      .includes("node_modules");
  } catch {
    return false;
  }
}

/** Whether the optimizer may bundle `specifier`: a module of a package installed in the app, which neither Vitest nor
 * the preset nor the app's own configuration keeps out of it. */
function bundles(root: string, specifier: string, excluded: ReadonlySet<string>): boolean {
  const name = packageOf(specifier);
  return (
    bare.test(specifier) &&
    !asset.test(specifier.slice(name.length)) &&
    !neverBundled.has(name) &&
    !specifier.startsWith("@basis/ui/analytics") &&
    !specifier.startsWith("@basis/ui/editor") &&
    !neverBundledScopes.some((scope) => name.startsWith(scope)) &&
    !excluded.has(name) &&
    !excluded.has(specifier) &&
    installedPackage(root, name)
  );
}

/** Every package module that a module under the app's `src/` imports a value from, which the optimizer may bundle, in
 * order. */
function importedDependencies(root: string, excluded: Iterable<string> = []): readonly string[] {
  const out = new Set(excluded);
  const specifiers = filesUnder(root, "src")
    .filter((file) => /\.tsx?$/u.test(file))
    .flatMap((file) => importsOf(file, readFileSync(path.join(root, file), "utf8")));
  return [...new Set(specifiers)].filter((specifier) => bundles(root, specifier, out)).toSorted();
}

/** In `vp test`, Vite pre-bundles what every module under `src/` imports before the browser tests start, and bundles
 * again whenever a module imports a package none did before, as this module's opening says. Vitest crawls only the
 * test files, so the app's modules are crawled too, which a fresh cache needs; and their imports are named, which a
 * cache that a run before left needs. */
function testDependenciesPlugin(): Plugin {
  return {
    apply: (_config, { mode }) => mode === "test",
    config: (config) => {
      const root = path.resolve(config.root ?? process.cwd());
      const include = importedDependencies(root, config.optimizeDeps?.exclude);
      return { optimizeDeps: { entries: [appModules], include: [...include] } };
    },
    name: "basis:test-dependencies",
  };
}

export { importedDependencies, importsOf, testDependenciesPlugin };
