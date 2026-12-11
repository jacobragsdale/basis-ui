/* The shot task's arguments, read without starting anything, so that tests can check them: the routes and the
 * options, and the name each shot's files take. The steps' grammar is shot-steps.ts's. */

import { themeNames } from "#theme/theme-names.ts";
import type { ThemeName } from "#theme/preferences.ts";

import { stepOf } from "./shot-step-parse.ts";
import type { Step } from "./shot-step-parse.ts";
import { readArgs } from "./task-args.ts";
import type { TaskSpec } from "./task-args.ts";
import { TaskError } from "./task-error.ts";

/** How long the page settles, once loaded and its network quiet, before its picture is taken, unless `--wait` says. */
const settleMs = 500;
const defaultWidth = 1280;
const defaultHeight = 800;

type Mode = "light" | "dark";
type Density = "compact" | "comfortable";

/** What the task was asked for. */
interface ShotOptions {
  /** The routes named, such as `/positions?book=rates`, in the order given. */
  readonly routes: readonly string[];
  /** Every route of the app's router as well, with `--all`. */
  readonly all: boolean;
  /** The theme, one `@basis/ui` ships; the default unless `--theme` names another. */
  readonly theme: ThemeName;
  readonly mode: Mode;
  /** Compact, the default, or comfortable. */
  readonly density: Density;
  readonly width: number;
  readonly height: number;
  readonly wait: number;
  /** The CSS selector of the one element to picture, rather than the whole page. */
  readonly selector: string | undefined;
  /** What to do on the page, in order, before its picture is taken. */
  readonly steps: readonly Step[];
  /** The folder of baselines to compare each picture with. */
  readonly compare: string | undefined;
  /** One line of JSON on stdout, rather than the files' paths. */
  readonly json: boolean;
  /** Emulate Windows High Contrast (`forced-colors: active`). */
  readonly forcedColors: boolean;
  /** Desktop zoom percentage (e.g. `200` for WCAG 2.2 200% zoom/reflow checks); `100` by default. */
  readonly zoom: number;
}

/** The options the task takes, for the line a word it does not know fails with. */
const optionNames =
  "--all, --mode, --density, --theme, --width, --height, --wait, --selector, --step, --compare, --forced-colors, --zoom and --json";

/** The shipped themes' names, as a sentence lists them: `a`, `a or b`, `a, b or c`. */
const themeList = themeNames.join(", ").replace(/, (?=[^,]*$)/u, " or ");

/** Each option that takes a value: the line it fails with when the value is missing or wrong. */
const valueErrors: Readonly<Record<string, string>> = {
  compare: "ERROR --compare takes the folder of baselines, such as --compare baselines.",
  density: "ERROR --density takes compact or comfortable, such as --density comfortable.",
  height: "ERROR --height takes a whole number of pixels, 1 or more, such as --height 1000.",
  mode: "ERROR --mode takes light or dark, such as --mode dark.",
  selector:
    "ERROR --selector takes the CSS selector of the element to picture, such as --selector main or --selector '#coupons'.",
  step: "ERROR --step takes a step, such as --step 'click:Save', --step 'type:#amount=100' or --step 'press:Enter'.",
  theme: `ERROR --theme takes the name of a theme @basis/ui ships (${themeList}), such as --theme ${themeNames[0]}.`,
  wait: "ERROR --wait takes a whole number of milliseconds, 0 or more, such as --wait 2000.",
  width: "ERROR --width takes a whole number of pixels, 1 or more, such as --width 390.",
  zoom: "ERROR --zoom takes a whole percentage, 50 or more, such as --zoom 200.",
};

/** The flags that take no value, and the setting each stands for. */
const flags: Readonly<Record<string, readonly [string, string]>> = {
  "--all": ["all", "true"],
  "--comfortable": ["density", "comfortable"],
  "--compact": ["density", "compact"],
  "--dark": ["mode", "dark"],
  "--forced-colors": ["forcedColors", "true"],
  "--json": ["json", "true"],
};

/** A whole number from `value`, at least `least`, or the option's failure. */
function whole(name: string, value: string, least: number): number {
  const parsed = Number(value);
  if (value.trim() === "" || !Number.isInteger(parsed) || parsed < least) {
    throw new TaskError(valueErrors[name] ?? "");
  }
  return parsed;
}

/** What was read so far: each setting's value as given, and the steps; and the root of Git Bash's MSYS, if known,
 * whose rewrite of a route it takes back. */
interface Read {
  readonly settings: Map<string, string>;
  readonly routes: string[];
  readonly steps: Step[];
  readonly msysRoot?: string | undefined;
  readonly defaultTheme?: ThemeName | undefined;
}

/** A Windows path, as `C:/Program Files/Git/positions`, which no route is. */
const windowsPath = /^[A-Za-z]:[\\/]/u;

/** `text` with forward slashes, and no slash at its end. */
function forward(text: string): string {
  return text.replaceAll("\\", "/").replace(/\/$/u, "");
}

/** The route Git Bash rewrote into `arg`, a Windows path under its MSYS `root`, as it rewrites an argument that starts
 * with one slash, `/conventions` into `C:/Program Files/Git/conventions`; or a failure that names the fix. */
function msysRoute(arg: string, root: string | undefined): string {
  const under = root === undefined ? undefined : forward(root);
  const given = arg.replaceAll("\\", "/");
  if (under !== undefined && `${given.toLowerCase()}/`.startsWith(`${under.toLowerCase()}/`)) {
    const rest = given.slice(under.length);
    return rest.startsWith("/") ? rest : `/${rest}`;
  }
  throw new TaskError(
    `ERROR ${JSON.stringify(arg)} is a Windows path, not a route, as Git Bash makes of a route such as /positions: run the command with MSYS_NO_PATHCONV=1 before it, as MSYS_NO_PATHCONV=1 vp run shot /positions, which leaves the route as written.`,
  );
}

/** Records `name`'s `value`, failing when the option was given before with another. */
function set(read: Read, name: string, value: string): void {
  const before = read.settings.get(name);
  if (before !== undefined && before !== value) {
    throw new TaskError(`ERROR --${name} is given twice, as ${before} and ${value}: give it once.`);
  }
  read.settings.set(name, value);
}

/** The values each option of a few may take. */
const choices: Readonly<Record<string, readonly string[]>> = {
  density: ["compact", "comfortable"],
  mode: ["light", "dark"],
  theme: themeNames,
};

const minZoom = 50;
const defaultZoom = 100;

/** The least each number may be. */
const least: Readonly<Record<string, number>> = { height: 1, wait: 0, width: 1, zoom: minZoom };

/** Fails when `value` is not one `--name` takes. */
function checkValue(name: string, value: string): void {
  if (choices[name]?.includes(value) === false) {
    throw new TaskError(valueErrors[name] ?? "");
  }
  const smallest = least[name];
  if (smallest !== undefined) {
    whole(name, value, smallest);
  }
}

/** Records `--name value`, checked as far as it can be without a page. */
function setValue(read: Read, name: string, value: string): void {
  if (name === "step") {
    read.steps.push(stepOf(value));
  } else {
    checkValue(name, value);
    set(read, name, value);
  }
}

/** The options `read` holds, with the defaults for the rest. */
function optionsFrom({ defaultTheme, settings, routes, steps }: Read): ShotOptions {
  const all = settings.get("all") === "true";
  if (routes.length === 0 && !all) {
    throw new TaskError(
      "ERROR vp run shot needs a route, or --all for every route: run vp run shot ROUTE, such as vp run shot /positions, or vp run shot --all.",
    );
  }
  if (steps.length > 0 && (all || routes.length > 1)) {
    throw new TaskError(
      "ERROR --step acts on one route, and this shot has more: give the route with its steps alone, such as vp run shot /settlements/new --step 'click:Save'.",
    );
  }
  const number = (name: string, fallback: number): number => Number(settings.get(name) ?? fallback);
  return {
    all,
    compare: settings.get("compare"),
    density: settings.get("density") === "comfortable" ? "comfortable" : "compact",
    forcedColors: settings.get("forcedColors") === "true",
    height: number("height", defaultHeight),
    json: settings.get("json") === "true",
    mode: settings.get("mode") === "dark" ? "dark" : "light",
    routes,
    selector: settings.get("selector"),
    steps,
    theme:
      themeNames.find((name) => name === settings.get("theme")) ?? defaultTheme ?? themeNames[0],
    wait: number("wait", settleMs),
    width: number("width", defaultWidth),
    zoom: number("zoom", defaultZoom),
  };
}

/** The task's flags: each that takes a value fails with its own line when the value is missing. */
const spec: TaskSpec = {
  flags: {
    ...Object.fromEntries(Object.keys(flags).map((flag) => [flag.slice(2), {}])),
    ...Object.fromEntries(
      Object.entries(valueErrors).map(([name, missing]) => [name, { missing, value: true }]),
    ),
  },
  task: "vp run shot",
  usage: `run vp run shot ROUTE, such as vp run shot /positions, or vp run shot --all, with the options ${optionNames}`,
};

/** A word that is no option: a route, or a Windows path Git Bash rewrote one into, which it takes back. */
function readRoute(read: Read, arg: string): void {
  if (arg.startsWith("/") || arg.startsWith("#")) {
    read.routes.push(arg);
  } else if (windowsPath.test(arg)) {
    read.routes.push(msysRoute(arg, read.msysRoot));
  } else {
    throw new TaskError(
      `ERROR ${JSON.stringify(arg)} is no route or option: a route starts with /, such as /positions, and the options are ${optionNames}.`,
    );
  }
}

/** The task's arguments, read, or a failure that says how to give them. An option's value follows it, or follows `=`
 * in the same word, as `--mode=dark`. A route Git Bash rewrote under `msysRoot` is taken back. */
function optionsOf(
  args: readonly string[],
  msysRoot?: string,
  defaultTheme?: ThemeName,
): ShotOptions {
  const read: Read = { defaultTheme, msysRoot, routes: [], settings: new Map(), steps: [] };
  const given = readArgs(args, spec);
  for (const { flag, value } of given.flags) {
    const setting = flags[`--${flag}`];
    if (setting === undefined) {
      setValue(read, flag, value ?? "");
    } else {
      set(read, ...setting);
    }
  }
  for (const arg of given.positionals) {
    readRoute(read, arg);
  }
  return optionsFrom(read);
}

/** A name of the route's or the selector's words joined by dashes, or by an underscore where a slash parts them. */
function slug(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, (gap) => (gap.includes("/") ? "_" : "-"))
    .replaceAll(/^[_-]+|[_-]+$/gu, "");
}

/** The files' name for `route`: the route's words joined by dashes, or by an underscore where a slash parts them, so
 * /a/b and /a-b differ; `home` for /. Given the options, it adds a part for each that differs from the default, as
 * `-dark` and `-comfortable`, `-THEME` for a theme other than the default, and `--SELECTOR` for one element. */
function nameOf(
  route: string,
  options?: Pick<ShotOptions, "density" | "mode" | "selector"> & {
    readonly forcedColors?: boolean;
    readonly theme?: string;
    readonly zoom?: number;
  },
): string {
  const base = slug(route) === "" ? "home" : slug(route);
  if (options === undefined) {
    return base;
  }
  const selector = options.selector === undefined ? "" : `--${slug(options.selector) || "element"}`;
  const theme = options.theme ?? themeNames[0];
  const zoom =
    options.zoom !== undefined && options.zoom !== defaultZoom
      ? `-zoom${String(options.zoom)}`
      : "";
  return [
    base,
    theme === themeNames[0] ? "" : `-${theme}`,
    options.mode === "dark" ? "-dark" : "",
    options.density === "comfortable" ? "-comfortable" : "",
    options.forcedColors === true ? "-forced-colors" : "",
    zoom,
    selector,
  ].join("");
}

export { nameOf, optionsOf };
export type { Density, Mode, ShotOptions };
