/* Keep the worker, its chunks and wasm together. Cleaning the core UI build must leave them intact. */
import { copyFileSync, cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const target = new URL("../../ui/analytics/", import.meta.url);
rmSync(target, { force: true, recursive: true });
cpSync(new URL("../dist/", import.meta.url), target, { recursive: true });
for (const file of ["LICENSE", "README.md"]) {
  copyFileSync(new URL(`../${file}`, import.meta.url), new URL(file, target));
}
// The staged files sit beside the stylesheet, not in the dist/ that the package's own scans.
const source = '@source "./dist";';
const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
if (!styles.includes(source)) {
  throw new Error(`packages/parallax/styles.css has no ${source} to point at the staged files.`);
}
writeFileSync(new URL("styles.css", target), styles.replace(source, '@source "./*.mjs";'));
