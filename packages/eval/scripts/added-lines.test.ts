/* The lines grade reads as added, from git's unified diff (scripts/added-lines.ts). */

import { describe, expect, test } from "vite-plus/test";

import { addedLines, countedFile } from "./added-lines.ts";

describe("the diff", () => {
  test("reads an added line that starts with ++ as a line, not a file's header", () => {
    const diff = [
      "diff --git a/src/a.ts b/src/a.ts",
      "--- a/src/a.ts",
      "+++ b/src/a.ts",
      "@@ -1,1 +1,3 @@",
      " let a = 1;",
      "+++ b/src/b.ts",
      "+a += 1;",
    ].join("\n");
    expect([...addedLines(diff)]).toStrictEqual([["src/a.ts", new Set([2, 3])]]);
  });

  test("names no lines for a deleted file", () => {
    const diff = ["--- a/src/gone.ts", "+++ /dev/null", "@@ -1,1 +0,0 @@", "-useMemo(1);"].join(
      "\n",
    );
    expect([...addedLines(diff)]).toStrictEqual([]);
  });
});

describe("the files counted", () => {
  test("are the app's own TypeScript under src/", () => {
    const files = [
      "src/pages/trades.tsx",
      "src/hooks/use-thing.ts",
      "src/api/client.ts",
      "src/__eval__/check.test.tsx",
      "src/routeTree.gen.ts",
      "src/vite-env.d.ts",
      "src/styles.css",
      "vite.config.ts",
    ];
    expect(files.filter((file) => countedFile(file))).toStrictEqual([
      "src/pages/trades.tsx",
      "src/hooks/use-thing.ts",
    ]);
  });
});
