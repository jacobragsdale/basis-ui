/* Oxlint configuration shared by basis-ui and its apps via `basisPreset()`.
 * Keeps correctness, suspicious, perf, a11y, React, TypeScript type-checking, @shadcn/lint, and basis/* guards,
 * while avoiding pedantic/style fragmentation limits (max-lines, max-statements, max-params, no-magic-numbers). */

import { fileURLToPath } from "node:url";
import type { OxlintConfig } from "vite-plus/lint";

import {
  bannedImports,
  bannedPatterns,
  bannedRounding,
  browserOnly,
  featureImports,
  generatedImports,
  testImports,
} from "./lint-bans.ts";
import { appLimits } from "./lint-limits.ts";
import {
  arbitraryValue,
  inlineStyle,
  rawColour,
  restyleFallback,
  unknownClass,
} from "./lint-messages.ts";

const corePlugins: NonNullable<OxlintConfig["plugins"]> = [
  "eslint",
  "typescript",
  "react",
  "jsx-a11y",
  "unicorn",
  "import",
  "promise",
  "oxc",
];

const lint: OxlintConfig = {
  categories: {
    correctness: "error",
    nursery: "off",
    pedantic: "off",
    perf: "error",
    restriction: "off",
    style: "off",
    suspicious: "error",
  },
  ignorePatterns: ["dist/**", "**/src/api/generated/**"],
  jsPlugins: [
    { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
    { name: "shadcn", specifier: fileURLToPath(import.meta.resolve("@shadcn/lint")) },
    {
      name: "basis",
      specifier: fileURLToPath(
        new URL(
          import.meta.url.endsWith(".ts") ? "lint-plugin.ts" : "lint-plugin.mjs",
          import.meta.url,
        ),
      ),
    },
  ],
  options: {
    denyWarnings: true,
    reportUnusedDisableDirectives: "off",
    typeAware: true,
    typeCheck: true,
  },
  overrides: [
    {
      files: ["**/src/api/**"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          { paths: bannedImports, patterns: bannedPatterns },
        ],
      },
    },
    {
      files: ["**/*.test.ts", "**/*.test.tsx"],
      plugins: [...corePlugins, "vitest"],
      rules: {
        "vitest/prefer-expect-assertions": "off",
        "vitest/require-test-timeout": "off",
        "eslint/no-restricted-properties": [
          "error",
          { message: browserOnly, object: "expect", property: "element" },
        ],
        "eslint/no-restricted-imports": [
          "error",
          { paths: testImports, patterns: [...bannedPatterns, generatedImports] },
        ],
      },
    },
    {
      files: ["**/*.browser.test.ts", "**/*.browser.test.tsx"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          { paths: featureImports, patterns: [...bannedPatterns, generatedImports] },
        ],
        "eslint/no-restricted-properties": "off",
      },
    },
    {
      files: ["**/vite.config.ts", "**/preset/lint-plugin.ts"],
      rules: {
        "import/no-default-export": "off",
      },
    },
  ],
  plugins: corePlugins,
  rules: {
    "eslint/no-restricted-imports": [
      "error",
      { paths: featureImports, patterns: [...bannedPatterns, generatedImports] },
    ],
    "eslint/no-restricted-properties": ["error", ...bannedRounding],
    "import/no-default-export": "error",
    "import/no-unassigned-import": ["error", { allow: ["**/*.css"] }],
    "oxc/no-accumulating-spread": "error",
    "react/react-in-jsx-scope": "off",
    "shadcn/no-arbitrary-values": ["error", { message: arbitraryValue }],
    "shadcn/no-inline-styles": ["error", { message: inlineStyle }],
    "shadcn/no-raw-colors": ["error", { message: rawColour }],
    "shadcn/no-restyle": [
      "error",
      {
        allow: ["layout"],
        deny: ["dark:*"],
        message: restyleFallback,
      },
    ],
    "shadcn/no-unknown-classes": ["error", { message: unknownClass }],
    "shadcn/require-static-classes": "error",
    "typescript/no-explicit-any": "error",
    "unicorn/no-abusive-eslint-disable": "error",
    "vite-plus/prefer-vite-plus-imports": "error",
    "vitest/no-importing-vitest-globals": "off",
    ...appLimits,
  },
  settings: {
    shadcn: {
      themeImports: ["^@basis/ui/"],
      ui: "@basis/ui",
    },
  },
};

export { lint };
