/* Two builds can happen to visit the same directories in the same order. Check the entries tsdown receives too. */
import path from "node:path";

import { expect, test } from "vite-plus/test";
import { z } from "zod";

import { filesUnder } from "#preset/files.ts";

const config: unknown = await import(new URL("../vite.config.ts", import.meta.url).href);
const pack = z.object({ entry: z.array(z.string()).min(1) });
const entries = z.object({ default: z.object({ pack }) }).parse(config).default.pack.entry;

test("pack entries use forward slashes and contain no glob characters", () => {
  expect(
    entries.filter((entry) => /[*?[\]{}\\]/u.test(entry)),
    "Expand globs and use forward slashes in vite.config.ts before handing entries to tsdown.",
  ).toStrictEqual([]);
});

test("pack entries include every codemod in sorted order", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const files = filesUnder(root, "src/codemods").filter((file) =>
    /^src\/codemods\/[^/]+\/[^/]+\.ts$/u.test(file),
  );
  const codemods = entries.filter((entry) => entry.startsWith("src/codemods/"));
  expect(codemods, "Sort the codemod entries in vite.config.ts.").toStrictEqual(
    codemods.toSorted(),
  );
  expect(codemods, "Include every src/codemods/*/*.ts file in the pack entries.").toStrictEqual(
    files,
  );
});
