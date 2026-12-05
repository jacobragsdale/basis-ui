// Writes catalogue.json, the component catalogue, from the package's source. Run it with `vp run @basis/ui#catalogue`
// after changing a component's props, docs or example; a test fails while it is stale.
import { writeFileSync } from "node:fs";

import { catalogueText } from "#catalogue/build.ts";
import { readArgs } from "#preset/task-args.ts";
import { runTask } from "#preset/task-error.ts";

const task = "vp run @basis/ui#catalogue";
const usage = `run ${task} alone, after changing a component's props, docs or example`;

await runTask(task, () => {
  readArgs(process.argv.slice(2), { flags: {}, most: 0, task, usage });
  const target = new URL("../catalogue.json", import.meta.url);
  writeFileSync(target, catalogueText());
  return `Wrote ${target.pathname}`;
});
