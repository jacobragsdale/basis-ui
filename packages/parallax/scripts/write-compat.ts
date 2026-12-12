/* The compatibility tarball contains only forwarding modules. Both sets of imports share the UI provider. */
import { mkdirSync, writeFileSync } from "node:fs";

const target = new URL("../compat/", import.meta.url);
mkdirSync(target, { recursive: true });
for (const entry of ["index", "internals", "worker"]) {
  const action = entry === "worker" ? "import" : "export * from";
  const path = entry === "index" ? "" : `/${entry}`;
  const source = `${action} "@basis/ui/analytics${path}";\n`;
  for (const extension of ["mjs", "d.mts"]) {
    writeFileSync(new URL(`${entry}.${extension}`, target), source);
  }
}
writeFileSync(new URL("styles.css", target), '@import "@basis/ui/analytics/styles.css";\n');
