import { fileURLToPath } from "node:url";

import { expect, test } from "vite-plus/test";

import { planSync, syncProblems } from "#preset/sync.ts";

// The verify tests sync their temporary copy first, so check the example as committed, too.
test("packages/example passes vp run sync --check without rewriting it", async () => {
  const root = fileURLToPath(new URL("../../example/", import.meta.url));
  const problems = await syncProblems(root, await planSync(root));
  expect(problems, "Run vp run sync in packages/example.").toStrictEqual([]);
});
