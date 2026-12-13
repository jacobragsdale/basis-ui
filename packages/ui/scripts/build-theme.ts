// Writes src/styles/theme.css from every shipped theme in src/theme/themes, src/theme/theme-names.ts with their
// names, and parallax's chart colours from the default, and copies beside the stylesheet the font file its tabular face
// names. Run it with `vp run @basis/ui#theme` after changing a theme's inputs or updating
// @fontsource-variable/inter. `vp run @basis/ui#theme new NAME` starts a theme's inputs file from the default's.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";

import { readArgs } from "#preset/task-args.ts";
import { runTask, TaskError } from "#preset/task-error.ts";

import { tabularFace, themeCss, themeNamesModule } from "#theme/css.ts";
import { defineTheme } from "#theme/inputs.ts";
import { mermaidPalettesModule } from "#theme/mermaid-palettes.ts";
import { parallaxChartsModule } from "#theme/parallax-charts.ts";
import { startTheme } from "#theme/start-theme.ts";
import { defaultTheme, themes } from "#theme/themes/index.ts";

const themesFolder = new URL("../src/theme/themes/", import.meta.url);

const usage =
  "run vp run @basis/ui#theme to write the themes, or vp run @basis/ui#theme new NAME to start one";

/** Checks `name` by defineTheme's rules, failing with its reason and the fix. */
function checkName(name: string): void {
  try {
    defineTheme({ ...defaultTheme, name });
  } catch (error) {
    throw new TaskError(
      `ERROR ${String(error instanceof Error ? error.message : error).replace(/\.$/u, "")}: ${usage}.`,
    );
  }
}

/** Writes `themes/NAME.ts` from the default's inputs file, Ink's, with its name and its opening comment replaced. */
function startThemeFile(name: string): string {
  checkName(name);
  const target = new URL(`${name}.ts`, themesFolder);
  if (existsSync(target) || themes.some((theme) => theme.name === name)) {
    throw new TaskError(
      `ERROR a theme named "${name}" exists already, at ${target.pathname}: name the new one otherwise, as vp run @basis/ui#theme new NAME.`,
    );
  }
  const source = readFileSync(new URL(`${defaultTheme.name}.ts`, themesFolder), "utf8");
  writeFileSync(target, startTheme(source, defaultTheme.name, name));
  return `Wrote ${target.pathname}\nAdd it to \`themes\` in ${new URL("index.ts", themesFolder).pathname}, then run vp run @basis/ui#theme.`;
}

/** Writes the themes' names, for the code that needs only those. */
function writeNames(): void {
  const target = new URL("../src/theme/theme-names.ts", import.meta.url);
  writeFileSync(target, themeNamesModule(themes));
  process.stdout.write(`Wrote ${target.pathname}\n`);
}

/** Writes parallax's chart colours, the defaults its canvases draw with before the stylesheet applies, from the
 * default theme. */
function writeParallaxCharts(): void {
  const target = new URL("../../parallax/src/theme/charts.ts", import.meta.url);
  writeFileSync(target, parallaxChartsModule(defaultTheme));
  process.stdout.write(`Wrote ${target.pathname}\n`);
}

/** Copies the tabular face's file and its licence beside the stylesheet, and removes any other font file there. The
 * tabular face is a second @font-face of Inter's own file, which a stylesheet can name only by a relative URL: an app's
 * bundler resolves none into a package. So the file, and its licence, are copied from the package. */
function copyTabularFace(): void {
  const require = createRequire(import.meta.url);
  const fonts = new URL("../src/styles/fonts/", import.meta.url);
  mkdirSync(fonts, { recursive: true });
  for (const stale of readdirSync(fonts).filter(
    (file) => file.endsWith(".woff2") && file !== tabularFace.file,
  )) {
    rmSync(new URL(stale, fonts));
    process.stdout.write(`Removed ${new URL(stale, fonts).pathname}, which nothing names\n`);
  }
  for (const [from, to] of [
    [tabularFace.source, tabularFace.file],
    ["@fontsource-variable/inter/LICENSE", "LICENSE"],
  ] as const) {
    copyFileSync(require.resolve(from), new URL(to, fonts));
    process.stdout.write(`Copied ${from} to ${new URL(to, fonts).pathname}\n`);
  }
}

/** Writes Mermaid's hex palettes for every shipped theme in both modes. */
function writeMermaidPalettes(): void {
  const target = new URL("../src/markdown/mermaid-palettes.ts", import.meta.url);
  writeFileSync(target, mermaidPalettesModule(themes));
  process.stdout.write(`Wrote ${target.pathname}\n`);
}

/** Writes the stylesheet, the themes' names and parallax's chart colours, and copies the tabular face. */
function writeThemes(): void {
  const target = new URL("../src/styles/theme.css", import.meta.url);
  writeFileSync(target, themeCss(themes));
  process.stdout.write(
    `Wrote ${target.pathname} with ${themes.map((theme) => theme.name).join(", ")}\n`,
  );
  writeNames();
  writeMermaidPalettes();
  writeParallaxCharts();
  copyTabularFace();
}

await runTask("vp run @basis/ui#theme", () => {
  const words = readArgs(process.argv.slice(2), {
    flags: {},
    task: "vp run @basis/ui#theme",
    usage,
  }).positionals;
  const [command, name, ...rest] = words;
  if (command === undefined) {
    writeThemes();
    return "";
  }
  if (command === "new" && name !== undefined && rest.length === 0) {
    return startThemeFile(name);
  }
  throw new TaskError(`ERROR vp run @basis/ui#theme takes no ${words.join(" ")}: ${usage}.`);
});
