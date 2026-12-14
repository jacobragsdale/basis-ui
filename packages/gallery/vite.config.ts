import { basisPlugins, basisPreset, basisTest } from "@basis/ui/preset";
import { defineConfig } from "vite-plus";

const preset = basisPreset();

export default defineConfig({
  ...preset,
  plugins: basisPlugins(),
  run: {
    tasks: {
      ...preset.run?.tasks,
      test: { command: "vp test", dependsOn: ["@basis/ui#build"] },
    },
  },
  test: await basisTest({ browser: false }),
});
