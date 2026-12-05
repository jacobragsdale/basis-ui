# The toolchain and the stack

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## The toolchain, at its strictest

The UI is React 19.3 with the React Compiler 1.0. Its toolchain is Vite+, VoidZero's MIT-licensed `vp` command, which
bundles Vite 8 with Rolldown, Vitest 5, Oxlint, Oxfmt, tsdown and a task runner, configured in one `vite.config.ts`.
basis-ui adds one lint plugin, `@shadcn/lint`, described below:

- TypeScript 7, the native compiler, with `strict` and every further check: `exactOptionalPropertyTypes`,
  `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`, `noImplicitOverride`, `noImplicitReturns`,
  `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `allowUnreachableCode: false`,
  `allowUnusedLabels: false`, `verbatimModuleSyntax`, `isolatedModules`, `erasableSyntaxOnly` and
  `noUncheckedSideEffectImports`.
- Oxlint with type-aware linting and type checking on, its built-in typescript, react, jsx-a11y, unicorn, import,
  promise and oxc plugins, vitest's on test files, and its correctness, suspicious, pedantic, perf, style and
  restriction categories at error: 623 rules, and 73 more on tests. Its experimental nursery category stays off. Where
  two rules conflict, one is turned off, given an option, or confined to the files it fits, with a one-line reason
  above it; spike 0.1 settled 26 such conflicts. A warning fails the check.
- Nine more rules are off or loosened, by the maintainer's choice on [2026-11-07](../decisions.md#decided), because they banned plain language
  features or forced file splits: `eslint/no-ternary`, `oxc/no-optional-chaining`, `react/jsx-max-depth`,
  `react/no-multi-comp`, `eslint/sort-imports`, and on tests `vitest/require-test-timeout` and
  `vitest/prefer-expect-assertions` are off; `eslint/no-magic-numbers` ignores -1, 0, 1, 2 and 100 and is off on tests;
  `import/max-dependencies` allows 20. The same day five more went, for obstructing basis-ui's own code without
  catching a bug: `eslint/capitalized-comments` and `eslint/sort-keys` are off, `eslint/id-length` allows `l`, `c`, `h`,
  `x`, `y` and `i`, `unicorn/no-useless-promise-resolve-reject` is off, and `eslint/max-lines-per-function` is off on
  tests.
- Six more are loosened in app code, by the maintainer's choice on [2026-11-09](../decisions.md#decided), because a table page failed all six
  without a UI bug among them, and each failure costs an agent a round; basis-ui's own code keeps them as they were,
  and packages/consumer keeps the page, which the app's lint passes. `eslint/max-lines-per-function` allows 200 lines,
  blanks and comments aside, since formatted JSX is most of a page's lines; `eslint/complexity` allows 30, since every
  `&&` and ternary a page renders by counts; `eslint/max-params` allows 4, past which an options object reads better;
  `eslint/id-length` also allows `a` and `b` (a comparator's sides), `e` (an event), `k` and `v` (an entry's key and
  value) and `_` (an unused parameter), and since 2026-12-05 leaves an object's property keys alone, which an API
  names, such as `q` in a call to the generated client; `eslint/no-magic-numbers` gives way to the preset's `basis/no-magic-numbers`,
  the same rule except that a number inside JSX may stand as itself; and `typescript/explicit-function-return-type` is
  off, since a handler's or a local helper's type is inferred and `typescript/explicit-module-boundary-types` still
  types every export. The same choice closed, on 2026-11-09, the holes that probes found open, each with an `ERROR` line
  that ends in its fix, in app code only, since basis-ui's own code is what they send an app to: an app's
  `src/styles.css`, `vite.config.ts`, `tsconfig.json`, `.gitignore` and dependencies held by the drift check, as
  [A UI repo](tasks.md#a-ui-repo) says; `basis/no-suppressions`, which refuses every `oxlint-disable` and `eslint-disable`
  comment but one naming `oxc/no-barrel-file` in `src/api`, the allowlist, a list of rule names with their folder in
  the preset's `suppressions.ts`, and every `@ts-expect-error`, `@ts-ignore` and `@ts-nocheck`, in place of
  `typescript/ban-ts-comment`, whose advice sent an app from one to another; `verify`'s suppressions stage, which
  reads every comment of `src/`, as Oxc's parser gives them, since a comment that turns off every rule hides from the
  lint, and `vp run review`'s count;
  `basis/theme-classes`, which refuses on a plain element a `dark:` variant, `!important`, a selector variant such as
  `[&>*]:`, a filter such as `grayscale` or `brightness-50`, black and white, and a class built from a template
  string, and since 2026-11-13 follows a `className` to the constant, object or helper of the file that writes it,
  reads `cn(...)` as clsx does, checks an app's own components as plain elements, and refuses classes from another
  module or a function's result, which no check can read; `basis/no-hand-rounding`, for `Math.ceil(n * 100) / 100` and its `floor` and `trunc` forms, and any of them over a power of ten or the factor its value was scaled by, and
  `toLocaleDateString`, `toLocaleTimeString`, `Intl.DateTimeFormat` and `Intl.RelativeTimeFormat` beside the number
  bans; `basis/no-as-child`, which refuses Radix's `asChild`, which shadcn's examples write, with the line that says to
  pass the element through `render` (step 6.7.10, 2026-11-11); `basis/no-fetch`, which also refuses `XMLHttpRequest`, `WebSocket`, `EventSource` and `navigator.sendBeacon`,
  and `fetch` in `src/api`, read also through an alias of the global object or destructured from it, and which
  basis-ui's own code keeps, its client layers aside; an import of `apiFetch` outside `src/api`, since only the
  generated client's hooks parse what it answers; imports of the libraries [Decided against](../decisions.md#decided-against) names;
  and, since 2026-12-05 (step 9.14), React's APIs that React 19 and the React Compiler made obsolete, which a probe of
  old React idioms found passing: `basis/no-obsolete-react`, which refuses `forwardRef`, `memo`, `useMemo`,
  `useCallback` and `useContext`, imported, re-exported or read off React, and React imported whole, each with its
  React 19 form, and `basis/no-context-provider`, which refuses `<Ctx.Provider>` for `<Ctx value={...}>`, but where the
  tag's name is imported from Base UI, whose `Tooltip.Provider`, `Toast.Provider` and `Drawer.Provider` are
  components; `react/hook-use-state` is off in app code, since a value made once is `const [value] =
  useState(() => init())`, with no setter. The parallax demo takes both rules too. The messages that
  sent an app to declare a class, a colour or a CSS rule in its stylesheet, `no-unknown-classes`',
  `no-arbitrary-values`' and `no-inline-styles`', name the theme's classes and tokens instead.
- Oxfmt with its defaults.

Two guarantees need more than Oxlint's built-in rules. Components the React Compiler cannot optimize fail the build,
through the compiler's `panicThreshold: "all_errors"`, which React Compiler 1.0 reads through Babel 7 (Babel 8 breaks it
on destructured defaults). Its Rust port in `@vitejs/plugin-react` caught the same faults three times faster in spike
0.1, and replaces it once it is no longer experimental. The design system's rules come from `@shadcn/lint`, shadcn's
linter for Tailwind design systems, which runs as an Oxlint JS plugin through Vite+'s `lint.jsPlugins`. Its errors say
which variant, size or token to use instead: `no-restyle` names each component's variants and sizes from the
catalogue and `vp run docs NAME`, and `no-raw-colors` names the tokens a colour means, such as `text-loss` for red,
rather than the nearest in hue:

| Rule                     | What it rejects                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `no-restyle`             | Restyling a `@basis/ui` component through `className`; each component declares what an app may change, which is mostly its placement |
| `no-raw-colors`          | Palette colours and hex values in place of the theme's tokens                                                                        |
| `no-arbitrary-values`    | Values off the theme's scales, such as `p-[13px]`                                                                                    |
| `no-inline-styles`       | `style` props that set anything but a CSS variable, and `<style>` elements                                                           |
| `no-unknown-classes`     | Classes Tailwind cannot generate, which include Tailwind's own palette, since the theme removes it                                   |
| `require-static-classes` | Classes built at run time, which no check can read                                                                                   |

It is pinned to an exact version, since it is at 0.2 and Oxlint still calls its JS plugins alpha. If it breaks, its
rules are turned off until it is fixed, and the gallery's screenshots catch what they would have.

## The stack

TanStack Router, whose search parameters are typed and validated, serves apps that keep their filters and layouts in the
URL; TanStack Query holds server state; Tailwind 4 and Base UI, which shadcn/ui made its default in July 2026, make the
components; TanStack Form holds form state; lucide supplies the icons; and Zod 4 guards every boundary. React Hook Form,
the better-known form library, is on the React Compiler's list of incompatible libraries, because the compiler memoizes
what its `watch()` returns; spike 0.1 confirmed that `watch()` fails the build, and that TanStack Form and TanStack
Table build at `panicThreshold: "all_errors"`.

The client is generated by orval from the repo's `openapi.json`: the types, a Zod schema per model, a TanStack Query
hook per operation, and MSW handlers for fixture mode. Generated types are not validation, so every response is parsed
by its schema before a component sees it. A response's schema checks every field it knows and drops the ones it does
not, so that an API can add a field without breaking a UI already deployed, as basis's contract promises.

## Dependencies and the supply chain

The firm installs packages only from its internal registry, and basis-ui keeps what comes from upstream small. Small,
stable code is copied into `@basis/ui`'s `src/vendor/`, with its license and the upstream version it came from: `cva`
and `clsx`, and the lucide icons the components use. Large, maintained packages are mirrored unchanged through the
internal registry, pinned exactly, and upgraded one reviewed pull request at a time, checked by the gallery's tests and
screenshots: Base UI and its eight dependencies, `cn`, `@shadcn/lint`, and the toolchain. Forking Base UI would mean
owning keyboard, focus and screen-reader behaviour across browsers, and losing its fixes. The shadcn CLI, with its 32
dependencies, is installed nowhere; its repository is read when porting a component. pnpm refuses package versions
younger than its minimum release age and runs no dependency's install script without approval, which closes the two
routes the 2025 npm worms used. An app's own dependencies are held to a list in the preset, the template's and the example's, by the
drift check since 2026-11-09, so a package joins any app only when the maintainer adds it there.

## Versions

TypeScript 7.0.2 is the stable release and 7.1 is in beta. The 7.1 plan schedules its release candidate for 2026-11-10
and its stable release for 2026-11-24, but its beta shipped two weeks behind that plan. The workspace pins 7.0.2: the
tsdown inside Vite+ 1.5.0 makes declaration files only with TypeScript 7.0, which it detects by the version's prefix, so
on the 7.1 beta a package build fails. The pin moves to 7.1 stable once a Vite+ release accepts it. orval brings
TypeScript 6 with it, which a pnpm override replaces with the workspace's version (spike 0.2). Node is the current LTS,
managed by `vp env`.
