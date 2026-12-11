/* The limits that differ between an app's code and basis-ui's own: the six the maintainer loosened in app code on
 * 2026-11-09, and the checks only app code has, which basis-ui's own code takes off as `libraryLimits`. lint.ts spreads
 * `appLimits` into the preset's rules, and the root vite.config.ts lays `libraryLimits` over them for all but its apps.
 * Every rule turned off or loosened has its reason on the line above it. */

import type { OxlintConfig } from "vite-plus/lint";

type Rules = NonNullable<OxlintConfig["rules"]>;

// OKLCH's channels are l, c and h, coordinates x and y, a counter i; Oxfmt unquotes keys the rule would accept.
const shortNames = ["c", "h", "i", "l", "x", "y"];
// -1, 0, 1, 2 and 100 read as themselves; other numbers still need a name.
const plainNumbers = [-1, 0, 1, 2, 100];

/** The six limits as basis-ui's own code keeps them, and the checks only an app has, off, since its code is what they
 * send an app to: the root vite.config.ts sets them for all but its apps, packages/example and packages/consumer. */
const libraryLimits: Rules = {
  "basis/no-as-child": "off",
  "basis/no-context-provider": "off",
  "basis/no-hand-rounding": "off",
  "basis/no-obsolete-react": "off",
  "basis/no-suppressions": "off",
  "basis/no-vague-dialog-action": "off",
  "basis/theme-classes": "off",
  "react/hook-use-state": "error",
  "typescript/ban-ts-comment": "error",
  "typescript/prefer-ts-expect-error": "error",
  "basis/no-magic-numbers": "off",
  "eslint/complexity": "error",
  "eslint/id-length": ["error", { exceptions: shortNames }],
  "eslint/max-lines-per-function": "error",
  "eslint/max-params": "error",
  "eslint/no-magic-numbers": ["error", { ignore: plainNumbers }],
  "typescript/explicit-function-return-type": "error",
};

/* The six limits in app code, loosened by the maintainer's choice on 2026-11-09: a table page failed all six without a
 * fault among them (packages/consumer/src/positions.tsx), and each failure costs an agent a round. */
const appLimits: Rules = {
  // A page's JSX is most of its lines once formatted; 200 lines of code, blanks and comments aside, is still too many.
  "eslint/max-lines-per-function": [
    "error",
    { max: 200, skipBlankLines: true, skipComments: true },
  ],
  // Every `&&` and ternary a page renders by counts; 30 still stops a function that decides too much.
  "eslint/complexity": ["error", { max: 30 }],
  // A filter of a row by three choices takes four; past four, an options object reads better.
  "eslint/max-params": ["error", { max: 4 }],
  /* Also a and b, a comparator's two sides; e, an event; k and v, an entry's key and value; _, a parameter unused.
   * An object's property key is not checked: an API names it, as `q` in `searchCounterparties({ query: { q } })`, and
   * an app cannot rename it. Variables, parameters and a destructured key renamed to a variable still are. */
  "eslint/id-length": [
    "error",
    { exceptions: [...shortNames, "_", "a", "b", "e", "k", "v"], properties: "never" },
  ],
  // `basis/no-magic-numbers` is the same rule, except that a number inside JSX may stand as itself.
  "eslint/no-magic-numbers": "off",
  "basis/no-magic-numbers": "error",
  // A handler's or a local helper's type is inferred; `explicit-module-boundary-types` still types every export.
  "typescript/explicit-function-return-type": "off",
  /* The holes probes found open, closed in app code (lint-plugin.ts): every network API, src/api's `fetch` too;
   * rounding by hand; a comment that turns a check off, but one suppressions.ts allows; Radix's asChild; and a plain
   * element's dark: variant, !important, selector, filter, black or white, or class built at run time; and React's
   * APIs that React 19 and the React Compiler made obsolete, <Ctx.Provider> among them. */
  "basis/no-as-child": "error",
  "basis/no-context-provider": "error",
  "basis/no-fetch": "error",
  "basis/no-hand-rounding": "error",
  "basis/no-obsolete-react": "error",
  "basis/no-suppressions": "error",
  "basis/no-vague-dialog-action": "error",
  "basis/theme-classes": "error",
  // `basis/no-suppressions` refuses every `@ts-` directive; these two would send an app from one to another.
  "typescript/ban-ts-comment": "off",
  "typescript/prefer-ts-expect-error": "off",
  /* `basis/no-obsolete-react` sends a value made once for a component's life to `const [value] = useState(() =>
   * init())`, which has no setter, and an app may not turn this rule off where it writes one. basis-ui's own code
   * keeps the rule. */
  "react/hook-use-state": "off",
};

export { appLimits, libraryLimits };
