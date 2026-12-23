import { existsSync } from "node:fs";

import { defineConfig } from "vite-plus";

import { basisPreset } from "./packages/ui/src/preset/index.ts";
import { appLimits, libraryLimits } from "./packages/ui/src/preset/lint-limits.ts";

const preset = basisPreset();
const { lint } = preset;
const browserTestRules = lint.overrides?.find(({ files }) =>
  files.includes("**/*.browser.test.tsx"),
)?.rules;
const browserSuites = ["packages/parallax/**/*.test.{ts,tsx}"];

const parallax = [
  "packages/parallax/crates/**",
  "packages/parallax/.cargo/**",
  "packages/parallax/*.toml",
  "packages/parallax/docs/**",
  "packages/parallax/*.md",
];
const parallaxGenerated = [
  "packages/ui/analytics/**",
  "packages/parallax/src/proto/**",
  "packages/parallax/wasm/**",
];
/** The showcase imports @basis/ui/analytics, whose types exist once Parallax is built, which needs Rust: until then
 * `vp check` leaves it out. CI builds Parallax, then checks the showcase. */
const analyticsTypes = new URL("packages/ui/analytics/index.d.mts", import.meta.url);
const needsAnalytics = existsSync(analyticsTypes) ? [] : ["packages/showcase/**"];
const generatedFixtures = "packages/*/tests/fixtures/*.json";
const apps = ["packages/consumer/**"];
const nodeCode = [
  "packages/*/scripts/**",
  "packages/*/tests/**",
  "packages/ui/src/preset/**",
  "packages/*/vite.config.ts",
  "vite.config.ts",
];

export default defineConfig({
  fmt: {
    ...preset.fmt,
    ignorePatterns: [
      ...(preset.fmt.ignorePatterns ?? []),
      ...parallax,
      ...parallaxGenerated,
      generatedFixtures,
    ],
  },
  lint: {
    ...lint,
    rules: { ...lint.rules, ...libraryLimits },
    ignorePatterns: [
      ...(lint.ignorePatterns ?? []),
      ...parallax,
      ...parallaxGenerated,
      ...needsAnalytics,
    ],
    overrides: [
      { files: apps, rules: appLimits },
      ...(lint.overrides ?? []),
      ...(browserTestRules === undefined
        ? []
        : [{ files: browserSuites, rules: browserTestRules }]),
      {
        files: [
          "packages/ui/src/**",
          "packages/parallax/src/**",
          "packages/*/tests/**",
          "packages/*/scripts/**",
        ],
        rules: { "eslint/no-restricted-properties": "off" },
      },
      { files: nodeCode, rules: { "import/no-nodejs-modules": "off" } },
      { files: ["packages/ui/src/testing/warn.ts"], rules: { "eslint/no-console": "off" } },
      { files: ["packages/ui/src/markdown/**"], rules: { "react/no-danger": "off" } },
      {
        files: ["packages/ui/src/api/**", "packages/parallax/tests/e2e/charts/harness/src/api/**"],
        rules: { "basis/no-fetch": "off" },
      },
    ],
  },
  run: {
    cache: true,
  },
  staged: {
    ...preset.staged,
    "packages/parallax/**/*.rs": "rustfmt --edition 2024",
  },
});
