/* What `basis:test-dependencies` names in `optimizeDeps.include` for `vp test`: the package modules an app's own
 * modules import a value from, so that a page's first import of one changes Vite's hash of the configuration and the
 * optimizer bundles it before the tests start, rather than mid-run, reloading the tests' page onto a second React. The
 * end-to-end proof, a fresh app's first run after a form page, is the template's `first-imports` stage
 * (packages/create/scripts/prove.ts). */

import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { resolveConfig } from "vite-plus";
import type { ResolvedConfig } from "vite-plus";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

import { importedDependencies, testDependenciesPlugin } from "#preset/test-dependencies.ts";

const root = mkdtempSync(path.join(tmpdir(), "basis-test-dependencies-"));

/** A package installed as pnpm installs it: its folder in node_modules/.pnpm, linked by name from node_modules. */
function installed(name: string): void {
  const store = path.join(root, "node_modules", ".pnpm", `${name.replace("/", "+")}@1.0.0`);
  const folder = path.join(store, "node_modules", name);
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "package.json"), JSON.stringify({ name, version: "1.0.0" }));
  mkdirSync(path.dirname(path.join(root, "node_modules", name)), { recursive: true });
  symlinkSync(folder, path.join(root, "node_modules", name), "junction");
}

/** A package of a workspace, linked from a folder outside node_modules, which Vite serves as source. */
function linked(name: string): void {
  const folder = path.join(root, "workspace", name);
  mkdirSync(folder, { recursive: true });
  mkdirSync(path.dirname(path.join(root, "node_modules", name)), { recursive: true });
  symlinkSync(folder, path.join(root, "node_modules", name), "junction");
}

const files: Readonly<Record<string, string>> = {
  "src/main.tsx": `import { createRoot } from "react-dom/client";
import "./styles.css";
import "@basis/ui/styles.css";
import { routeTree } from "#routes.ts";
`,
  "src/pages/booking.tsx": `import { FormTextField, type FieldBinding } from "@basis/ui";
import { Markdown } from "@basis/ui/markdown";
import { useForm } from "@tanstack/react-form";
import type { ReactElement } from "react";
import type { z } from "zod";
import { type Grid } from "@basis/parallax";
import { http } from "msw";
const note = "é, ✓: the spans count UTF-16";
const chart = await import("@basis/parallax");
const analytics = await import("@basis/ui/analytics");
const later = await import(\`@basis/ui/numbers\`);
const page = await import("./other.tsx");
const named = "left-pad";
const computed = await import(named);
`,
  "src/pages/booking.test.ts": `import { renderApp } from "@basis/ui/testing";
import { expect, test } from "vite-plus/test";
import { page } from "vitest/browser";
import { userEvent } from "@vitest/browser/context";
`,
  "src/api/client.ts": `export * from "./generated/client.ts";
export { faker } from "@faker-js/faker";
export type { Session } from "react";
export { helper } from "linked-helper";
export { missing } from "not-installed";
`,
  "src/styles.css": '@import "tailwindcss";\n',
};

beforeAll(() => {
  for (const name of [
    "@basis/parallax",
    "@basis/ui",
    "@faker-js/faker",
    "@tanstack/react-form",
    "@vitest/browser",
    "msw",
    "react",
    "react-dom",
    "vite-plus",
    "vitest",
    "zod",
  ]) {
    installed(name);
  }
  linked("linked-helper");
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
});

afterAll(() => {
  rmSync(root, { force: true, recursive: true });
});

describe(importedDependencies, () => {
  test("names each installed package module the app's modules import a value from, once, in order", () => {
    expect(importedDependencies(root)).toStrictEqual([
      "@basis/ui",
      "@basis/ui/markdown",
      "@basis/ui/numbers",
      "@basis/ui/testing",
      "@faker-js/faker",
      "@tanstack/react-form",
      "react-dom/client",
    ]);
  });

  test("leaves out what the app's configuration excludes, by its package or its module", () => {
    expect(importedDependencies(root, ["@basis/ui/markdown", "@faker-js/faker"])).toStrictEqual([
      "@basis/ui",
      "@basis/ui/numbers",
      "@basis/ui/testing",
      "@tanstack/react-form",
      "react-dom/client",
    ]);
  });

  test("names nothing for an app with no src/", () => {
    const empty = mkdtempSync(path.join(tmpdir(), "basis-test-dependencies-empty-"));
    try {
      expect(importedDependencies(empty)).toStrictEqual([]);
    } finally {
      rmSync(empty, { force: true, recursive: true });
    }
  });
});

/** What the optimizer is configured with in the app, under the plugin, in `mode`. */
async function optimizerIn(mode: string): Promise<ResolvedConfig["optimizeDeps"]> {
  const resolved = await resolveConfig(
    {
      configFile: false,
      logLevel: "silent",
      mode,
      optimizeDeps: { exclude: ["react-dom"] },
      plugins: [testDependenciesPlugin()],
      root,
    },
    "serve",
  );
  return resolved.optimizeDeps;
}

describe(testDependenciesPlugin, () => {
  test("names the app's imports for the optimizer, and crawls its modules, in vp test alone", async () => {
    const tested = await optimizerIn("test");
    expect(tested.entries).toStrictEqual(["src/**/*.{ts,tsx}"]);
    expect(tested.include).toStrictEqual([
      "@basis/ui",
      "@basis/ui/markdown",
      "@basis/ui/numbers",
      "@basis/ui/testing",
      "@faker-js/faker",
      "@tanstack/react-form",
    ]);
    const developed = await optimizerIn("development");
    expect(developed.entries).toBeUndefined();
    expect(developed.include).toStrictEqual([]);
  });
});
