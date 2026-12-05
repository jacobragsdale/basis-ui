/* Panels that open and close, an Accordion's, a Collapsible's and the sidebar's, name the properties they move, through
 * styles.css's transition-panel and transition-sidebar, rather than transition-all, which has the browser watch every
 * property of every one on the page. Their look is the gallery's screenshots'. */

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
