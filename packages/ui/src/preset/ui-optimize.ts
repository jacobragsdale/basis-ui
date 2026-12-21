/* In `vp dev`, pre-bundle `@basis/ui` and the browser subpaths the app imports from it.
 *
 * `@basis/ui` builds with `unbundle: true` (one module per component and icon) so production builds tree-shake unused
 * components. When the package is linked from a workspace rather than installed in `node_modules`, Vite leaves it out
 * of dependency optimization unless named in `optimizeDeps.include`, turning one page load into 500+ separate ESM
 * requests. Naming `@basis/ui` and the subpaths the app imports collapses them into cached pre-bundled chunks in
 * `vp dev` without pulling unused heavy subpaths such as `@basis/ui/markdown`. */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Plugin } from "vite-plus";
import { z } from "zod";

import { filesUnder, readJson } from "./files.ts";
import { installedManifest } from "./installed.ts";
import { importsOf } from "./test-dependencies.ts";

/** Browser-safe subpaths of `@basis/ui` that Vite can pre-bundle when the app's source imports them. */
const runtimeSubpaths: ReadonlySet<string> = new Set([
  "@basis/ui",
  "@basis/ui/markdown",
  "@basis/ui/numbers",
  "@basis/ui/utils",
]);

/** Collects runtime `@basis/ui` subpaths imported from `src/` that are not excluded. */
function importedUiSubpaths(root: string, excluded: ReadonlySet<string>): readonly string[] {
  const found = new Set<string>(["@basis/ui"]);
  const sourceFiles = filesUnder(root, "src").filter((name) => /\.tsx?$/u.test(name));
  for (const file of sourceFiles) {
    for (const specifier of importsOf(file, readFileSync(path.join(root, file), "utf8"))) {
      if (runtimeSubpaths.has(specifier) && !excluded.has(specifier)) {
        found.add(specifier);
      }
    }
  }
  return [...found].toSorted();
}

/** The `@basis/ui` entries to pre-bundle for the app at `root`, respecting any exclusions. */
function uiOptimizedEntries(root: string, excluded: Iterable<string> = []): readonly string[] {
  if (installedManifest(root, "@basis/ui") === undefined) {
    return [];
  }
  const out = new Set(excluded);
  return out.has("@basis/ui") ? [] : importedUiSubpaths(root, out);
}

/** Pre-bundles `@basis/ui` and its imported runtime subpaths in `vp dev` alone (`vp test` has `basis:test-dependencies`). */
function uiOptimizeDepsPlugin(): Plugin {
  return {
    apply: (_config, { command, mode }) => command === "serve" && mode !== "test",
    config: (config) => {
      const root = path.resolve(config.root ?? process.cwd());
      const include = uiOptimizedEntries(root, config.optimizeDeps?.exclude);
      return include.length > 0 ? { optimizeDeps: { include: [...include] } } : {};
    },
    name: "basis:ui-optimize-deps",
  };
}

/** Only apps importing the analytics entry need its worker dependencies and Tailwind sources. */
function usesAnalytics(root: string): boolean {
  return filesUnder(root, "src").some((file) => {
    if (!/\.tsx?$/u.test(file)) {
      return false;
    }
    const text = readFileSync(path.join(root, file), "utf8");
    return (
      text.includes("@basis/ui/analytics") &&
      importsOf(file, text).some((name) => name.startsWith("@basis/ui/analytics"))
    );
  });
}

/** Only apps importing the editor entry need Monaco's worker exclusion from dep pre-bundling. */
function usesEditor(root: string): boolean {
  return filesUnder(root, "src").some((file) => {
    if (!/\.tsx?$/u.test(file)) {
      return false;
    }
    const text = readFileSync(path.join(root, file), "utf8");
    return (
      text.includes("@basis/ui/editor") &&
      importsOf(file, text).some((name) => name.startsWith("@basis/ui/editor"))
    );
  });
}

const manifestSchema = z.object({
  peerDependencies: z.object({ "monaco-editor": z.string() }),
});

/** Fails with the fix when `monaco-editor`, an optional peer that only the editor needs, is not installed where
 * `from`, a module of `@basis/ui`, can import it. */
function requireMonaco(from: string = import.meta.url): void {
  try {
    createRequire(from).resolve("monaco-editor/editor/editor.api");
  } catch {
    const manifest = readJson(fileURLToPath(new URL("../../package.json", import.meta.url)));
    const version = manifestSchema.parse(manifest).peerDependencies["monaco-editor"];
    throw new Error(
      `ERROR src/ imports @basis/ui/editor, which needs monaco-editor: run vp add monaco-editor@${version}.`,
    );
  }
}

export { requireMonaco, uiOptimizeDepsPlugin, uiOptimizedEntries, usesAnalytics, usesEditor };
