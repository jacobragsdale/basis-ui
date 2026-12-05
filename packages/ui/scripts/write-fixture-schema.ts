// Writes schema/fixture-record.schema.json from src/fixtures/record.ts. Run it with `vp run @basis/ui#fixture-schema`
// after changing the fixture record format.
import { writeFileSync } from "node:fs";

import { fixtureRecordJsonSchema } from "#fixtures/record.ts";
import { readArgs } from "#preset/task-args.ts";
import { runTask } from "#preset/task-error.ts";

const task = "vp run @basis/ui#fixture-schema";
const usage = `run ${task} alone, after changing the fixture record format`;

await runTask(task, () => {
  readArgs(process.argv.slice(2), { flags: {}, most: 0, task, usage });
  const target = new URL("../schema/fixture-record.schema.json", import.meta.url);
  writeFileSync(target, `${JSON.stringify(fixtureRecordJsonSchema(), undefined, 2)}\n`);
  return `Wrote ${target.pathname}`;
});
