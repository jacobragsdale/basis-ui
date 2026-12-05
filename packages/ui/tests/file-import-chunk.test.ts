/* FileImport loads the workbook reader only when a workbook is chosen: an app's bundle of FileImport holds the CSV
 * reader in the chunk the page loads, and the workbook reader, with its unzipping and XML, in a chunk of its own. The
 * bundle is of dist/, as an app installs it, which `vp run @basis/ui#build` writes, as tree-shaking.test.ts's are. */

import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "vite-plus";
import { afterAll, describe, expect, test, vi } from "vite-plus/test";

// A build, which a busy CI runner can make take many seconds.
vi.setConfig({ testTimeout: 60_000 });

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

/** A chunk of an app's build: whether the page loads it first, and its code. */
interface Chunk {
  readonly entry: boolean;
  readonly code: string;
}

/** The chunks an app's build makes of `source`, an entry module, without its dependencies or minifying. */
async function chunksOf(root: string, source: string): Promise<readonly Chunk[]> {
  const entry = path.join(root, "main.ts");
  writeFileSync(entry, source);
  const output = await build({
    build: {
      lib: { entry, formats: ["es"] },
      minify: false,
      rolldownOptions: { external: (id) => !(id.startsWith(".") || path.isAbsolute(id)) },
      write: false,
    },
    configFile: false,
    logLevel: "silent",
    root,
  });
  const results = Array.isArray(output) ? output : [output];
  return results
    .flatMap((result) => ("output" in result ? result.output : []))
    .flatMap((chunk) =>
      chunk.type === "chunk" ? [{ code: chunk.code, entry: chunk.isEntry }] : [],
    );
}

describe("FileImport's workbook reader", () => {
  const root = mkdtempSync(path.join(tmpdir(), "basis-ui-file-import-"));
  afterAll(() => {
    rmSync(root, { force: true, recursive: true });
  });

  test("is a chunk of its own, which the page loads only when a workbook is chosen", async () => {
    const index = path.join(packageRoot, "dist", "index.mjs");
    expect(existsSync(index), "run vp run @basis/ui#build first: this bundles its dist/").toBe(
      true,
    );
    const chunks = await chunksOf(
      root,
      `import { FileImport } from ${JSON.stringify(index)};\nexport { FileImport };\n`,
    );
    const [page, ...rest] = [...chunks].toSorted(
      (left, right) => Number(right.entry) - Number(left.entry),
    );
    expect(page?.entry).toBe(true);
    expect(page?.code).toContain("function FileImport(");
    expect(page?.code).toContain("function parseCsv(");
    expect(page?.code).not.toContain("function readWorkbook(");
    expect(rest.filter((chunk) => chunk.code.includes("function readWorkbook("))).toHaveLength(1);
  });
});
