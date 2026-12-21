/* What moves names the properties it moves, as the sidebar does through styles.css's transition-sidebar, rather than
 * transition-all, which has the browser watch every property. */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "vite-plus/test";

const components = new URL("../src/components/", import.meta.url).pathname;

test("no component transitions every property", () => {
  const using = readdirSync(components)
    .filter((file) => file.endsWith(".tsx"))
    .filter((file) => readFileSync(path.join(components, file), "utf8").includes("transition-all"));
  expect(using).toStrictEqual([]);
});
