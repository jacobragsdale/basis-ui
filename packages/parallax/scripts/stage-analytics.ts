/* Keep the worker, its chunks and wasm together. Cleaning the core UI build must leave them intact. */
import { copyFileSync, cpSync, rmSync, writeFileSync } from "node:fs";

const target = new URL("../../ui/analytics/", import.meta.url);
rmSync(target, { force: true, recursive: true });
cpSync(new URL("../dist/", import.meta.url), target, { recursive: true });
for (const file of ["LICENSE", "README.md"]) {
  copyFileSync(new URL(`../${file}`, import.meta.url), new URL(file, target));
}
writeFileSync(new URL("styles.css", target), '@source "./*.mjs";\n');
