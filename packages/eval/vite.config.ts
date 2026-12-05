import { defineConfig } from "vite-plus";

/* The harness's commands, each a Node script that runs outside the workspace's apps (README.md). None is cached: each
 * reads the machine's state, the trials folder and the checkout's commit, which no task input names. */
const node = (script: string): { readonly cache: false; readonly command: string } => ({
  cache: false,
  command: `node scripts/${script}.ts`,
});

export default defineConfig({
  run: {
    tasks: {
      base: node("base"),
      grade: node("grade"),
      prove: node("prove"),
      "regrade-idioms": node("regrade-idioms"),
      report: node("report"),
      round: node("round"),
      trial: node("trial"),
    },
  },
  // The harness's own unit tests, in Node; the base app's tests and the tasks' checks run in a trial's app.
  test: { include: ["scripts/**/*.test.ts"] },
});
