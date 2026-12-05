/* The gallery's test tasks, as its vite.config.ts gives them to `vp run`: each builds @basis/ui first, since the
 * gallery's tests read the build, so a test never runs on a build older than the source. */

import { describe, expect, test } from "vite-plus/test";

/** The gallery's configuration, as `vp run` reads it, in a Node DOM's run so that it starts no browser. */
async function galleryTasks(): Promise<Readonly<Record<string, unknown>>> {
  process.env["BASIS_TEST_DOM"] = "node";
  const { href } = new URL("../../gallery/vite.config.ts", import.meta.url);
  const loaded: unknown = await import(href);
  const config: unknown =
    typeof loaded === "object" && loaded !== null ? Reflect.get(loaded, "default") : undefined;
  // The plugins load when the configuration is read and nothing here waits for them otherwise, so a load still under
  // way when the test ends would fail the run after it.
  const plugins: unknown =
    typeof config === "object" && config !== null ? Reflect.get(config, "plugins") : undefined;
  const loading: readonly unknown[] = Array.isArray(plugins) ? plugins : [];
  await Promise.all(loading);
  const run: unknown =
    typeof config === "object" && config !== null ? Reflect.get(config, "run") : undefined;
  const tasks: unknown =
    typeof run === "object" && run !== null ? Reflect.get(run, "tasks") : undefined;
  return typeof tasks === "object" && tasks !== null ? { ...tasks } : {};
}

describe("the gallery's test tasks", () => {
  test.each(["test", "test-node"])("%s builds @basis/ui first", async (name) => {
    const tasks = await galleryTasks();
    expect(tasks[name]).toMatchObject({ dependsOn: ["@basis/ui#build"] });
  });
});
