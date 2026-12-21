/* What the preset does for an app that imports `@basis/ui/editor`: Vite serves the editor's modules as they are, so
 * what they import must be ready for a browser, and `monaco-editor` must be installed. */

import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { resolveConfig } from "vite-plus";
import type { ResolvedConfig } from "vite-plus";
import { afterEach, describe, expect, test } from "vite-plus/test";

import { basisPlugins } from "#preset/index.ts";
import { requireMonaco } from "#preset/ui-optimize.ts";

import { makeApp, removeApp } from "./fixture-app.ts";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    removeApp(root);
  }
});

/** What `vp dev` pre-bundles for an app whose page is `source`. */
async function optimizerFor(source: string): Promise<ResolvedConfig["optimizeDeps"]> {
  const root = makeApp({ "src/main.tsx": source });
  roots.push(root);
  const config = await resolveConfig(
    { configFile: false, logLevel: "silent", plugins: basisPlugins(), root },
    "serve",
  );
  return config.optimizeDeps;
}

describe("the editor in vp dev", () => {
  test("is served as it is, with the CommonJS modules it reaches pre-bundled", async () => {
    const { exclude, include } = await optimizerFor(
      'import { CodeEditor } from "@basis/ui/editor";\nexport { CodeEditor };\n',
    );
    expect(exclude).toEqual(expect.arrayContaining(["@basis/ui/editor", "monaco-editor"]));
    expect(include).toEqual(
      expect.arrayContaining([
        "@basis/ui > highlight.js/lib/common",
        "@basis/ui > lucide-react",
        "@basis/ui > @base-ui/react > use-sync-external-store/shim",
        "@basis/ui > @base-ui/react > use-sync-external-store/shim/with-selector",
      ]),
    );
  });

  test("costs an app that does not import it nothing", async () => {
    const { exclude, include } = await optimizerFor(
      'import type { EditorLanguage } from "@basis/ui/editor";\nexport type { EditorLanguage };\n',
    );
    expect(exclude ?? []).not.toContain("monaco-editor");
    expect((include ?? []).filter((name) => name.includes("use-sync-external-store"))).toEqual([]);
  });
});

describe(requireMonaco, () => {
  test("passes where monaco-editor is installed, and otherwise gives the command that installs it", () => {
    expect(() => {
      requireMonaco();
    }).not.toThrow();
    const root = makeApp({});
    roots.push(root);
    const manifest = readFileSync(new URL("../package.json", import.meta.url), "utf8");
    const version = /"peerDependencies": \{[^}]*"monaco-editor": "([^"]+)"/u.exec(manifest)?.[1];
    expect(version).toBeDefined();
    expect(() => {
      requireMonaco(pathToFileURL(path.join(root, "main.js")).href);
    }).toThrow(
      `ERROR src/ imports @basis/ui/editor, which needs monaco-editor: run vp add monaco-editor@${String(version)}.`,
    );
  });
});
