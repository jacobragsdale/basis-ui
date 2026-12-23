/* Lint rule differences between library code (`basis-ui`) and app code. */

import type { OxlintConfig } from "vite-plus/lint";

type Rules = NonNullable<OxlintConfig["rules"]>;

/** Rules relaxed in basis-ui's own library code (since it implements the primitives apps are directed to). */
const libraryLimits: Rules = {
  "basis/no-as-child": "off",
  "basis/no-context-provider": "error",
  "basis/no-hand-rounding": "off",
  "basis/no-obsolete-react": "error",
  "basis/no-raw-control": "off",
  "basis/no-suppressions": "off",
  "basis/no-vague-dialog-action": "off",
  "basis/theme-classes": "off",
  "typescript/ban-ts-comment": "error",
  "typescript/prefer-ts-expect-error": "error",
};

/** High-signal design-system and safety guards enforced in app code. */
const appLimits: Rules = {
  "basis/no-as-child": "error",
  "basis/no-context-provider": "error",
  "basis/no-fetch": "error",
  "basis/no-hand-rounding": "error",
  "basis/no-obsolete-react": "error",
  "basis/no-raw-control": "error",
  "basis/no-suppressions": "error",
  "basis/no-vague-dialog-action": "error",
  "basis/theme-classes": "error",
  "typescript/ban-ts-comment": "off",
  "typescript/prefer-ts-expect-error": "off",
  "react/hook-use-state": "off",
};

export { appLimits, libraryLimits };
