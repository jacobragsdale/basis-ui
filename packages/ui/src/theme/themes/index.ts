// The theme `@basis/ui` ships, which `vp run @basis/ui#theme` writes into `src/styles/theme.css` at `:root`: Ink, the
// only one, by the maintainer's decision of 2026-12-13. The generator still takes a list, the default first and each
// other under `[data-theme="name"]`, as the gallery's theme studio writes its theme; `vp run @basis/ui#theme new NAME`
// starts a theme's inputs file from Ink's.

import type { ThemeInputs } from "#theme/inputs.ts";

import { theme as ink } from "./ink.ts";

/** Every shipped theme, the default first: Ink alone. */
const themes: readonly [ThemeInputs, ...ThemeInputs[]] = [ink];

export { themes };
export { theme as defaultTheme } from "./ink.ts";
