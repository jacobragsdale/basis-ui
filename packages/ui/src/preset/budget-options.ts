/* `vp run budget`'s budgets and verdict, without a browser, so that tests can check them. An app gives each route a
 * budget in its `vite.config.ts`, as `basisPreset({ budget: { "/": { css: 30, js: 180 } } })`: the kilobytes of
 * JavaScript and of CSS, gzipped, that opening the route may load. The preset passes them to the task as arguments,
 * one a route, such as `/=180,25`. */

import { TaskError } from "./task-error.ts";

/** What a route may load, in kilobytes (1,000 bytes) gzipped, as `vp build` reports them. */
interface RouteBudget {
  readonly js: number;
  readonly css: number;
}

/** Each route's budget, by its path, such as `/` or `/bonds/US91282CRF04`. */
type Budget = Readonly<Record<string, RouteBudget>>;

/** A file of the build a route loaded: its path in `dist/`, `/`-separated, as `assets/index-BH3Vat0m.js`, and its
 * size gzipped, in bytes. */
interface LoadedFile {
  readonly file: string;
  readonly bytes: number;
}

/** What opening a route loaded, in bytes gzipped, and each file of it. */
interface RouteWeight {
  readonly route: string;
  readonly js: number;
  readonly css: number;
  readonly files: readonly LoadedFile[];
}

/** What a route loaded when it last passed its budget: each file's size by its name without the build's hash, as
 * `assets/index-*.js`, so a file of the same code in another build is the same file. */
interface PassedWeight {
  /** When it was weighed, as an ISO 8601 time. */
  readonly at: string;
  readonly files: Readonly<Record<string, number>>;
}

/** What the budget's lines read besides the weights: each route's last pass, by route, and the build's entry scripts,
 * which every route loads, by their path in `dist/`. */
interface BudgetHistory {
  readonly passed: Readonly<Record<string, PassedWeight>>;
  readonly entries: readonly string[];
}

const example = 'basisPreset({ budget: { "/": { css: 30, js: 180 } } })';
const bytesPerKilobyte = 1000;

/** The task's arguments for `budget`, one a route, as `ROUTE=JS,CSS`. */
function budgetArgs(budget: Budget): string[] {
  return Object.entries(budget).map(
    ([route, { js, css }]) => `${route}=${String(js)},${String(css)}`,
  );
}

/** The failure for a route whose budget is not two numbers of kilobytes. */
function notKilobytes(route: string): TaskError {
  return new TaskError(
    `ERROR the budget for ${route} is not two numbers of kilobytes above 0: give it as ${example} in vite.config.ts.`,
  );
}

/** A budget's kilobytes from the task's argument, or a failure that names the route. */
function kilobytes(route: string, text: string | undefined): number {
  const value = Number(text);
  if (text === undefined || text.trim() === "" || !Number.isFinite(value) || value <= 0) {
    throw notKilobytes(route);
  }
  return value;
}

/** One route's budget from its argument, `ROUTE=JS,CSS`, or a failure that names the route. */
function routeBudget(arg: string): readonly [string, RouteBudget] {
  const separator = arg.lastIndexOf("=");
  const route = separator === -1 ? arg : arg.slice(0, separator);
  if (separator === -1 || !route.startsWith("/")) {
    throw new TaskError(
      `ERROR the budget's route ${route} does not start with /: name each route by its path, as ${example} in vite.config.ts.`,
    );
  }
  const [js, css, ...rest] = arg.slice(separator + 1).split(",");
  if (rest.length > 0) {
    throw notKilobytes(route);
  }
  return [route, { css: kilobytes(route, css), js: kilobytes(route, js) }];
}

/** The budgets the task's arguments carry, or a failure that says how to give them. */
function budgetOf(args: readonly string[]): Budget {
  if (args.length === 0) {
    throw new TaskError(
      `ERROR vp run budget has no routes to weigh: give each route a budget in vite.config.ts, as ${example}, in kilobytes gzipped.`,
    );
  }
  return Object.fromEntries(args.map((arg) => routeBudget(arg)));
}

/** Bytes as kilobytes with one decimal, as `vp build` prints them. */
function shown(bytes: number): string {
  return (bytes / bytesPerKilobyte).toFixed(1);
}

/** A built file's name without the hash the build gives it, as `assets/index-*.js` for `assets/index-BH3Vat0m.js`. */
function unhashed(file: string): string {
  return file.replace(/-[\w-]{8}(?=\.(?:m?js|css)$)/u, "-*");
}

/** Whether a built file is JavaScript or CSS. */
function kindOf(file: string): "css" | "js" | undefined {
  if (/\.m?js$/u.test(file)) {
    return "js";
  }
  return file.endsWith(".css") ? "css" : undefined;
}

/** The sizes of a route's files of one kind, by their names without the hash; two files of one name add up. */
function byName(files: readonly LoadedFile[]): Readonly<Record<string, number>> {
  const sizes: Record<string, number> = {};
  for (const { file, bytes } of files) {
    const name = unhashed(file);
    sizes[name] = (sizes[name] ?? 0) + bytes;
  }
  return sizes;
}

/** What a route loaded, as its last pass records it. */
function passedWeight(weight: RouteWeight, at: Date): PassedWeight {
  return { at: at.toISOString(), files: byName(weight.files) };
}

/** The most files a line names, so that it stays one line a person reads. */
const namedAtMost = 3;
/** The least change in bytes worth naming, 0.1 kB as the lines show it. */
const leastChange = 100;

/** "a, b and c". */
function listed(items: readonly string[]): string {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1) ?? ""}`;
}

/** The largest files of `kind` the route loaded, each with its size, the entry named as such. */
function largest(weight: RouteWeight, kind: "css" | "js", entries: readonly string[]): string {
  const files = weight.files
    .filter(({ file }) => kindOf(file) === kind)
    .toSorted((left, right) => right.bytes - left.bytes)
    .slice(0, namedAtMost)
    .map(({ file, bytes }) => {
      const entry = entries.includes(file) ? " (the entry, which every route loads)" : "";
      return `${file} ${shown(bytes)} kB${entry}`;
    });
  return `its largest ${kind === "js" ? "scripts" : "stylesheets"} are ${listed(files)}`;
}

/** What grew of `kind` since the route last passed: each file that grew or is new, most first, and whether the entry
 * is among them; or nothing when the route has not passed before, or nothing grew. */
function grown(
  weight: RouteWeight,
  kind: "css" | "js",
  history: BudgetHistory,
): { readonly text: string; readonly entry: boolean } | undefined {
  const before = history.passed[weight.route];
  if (before === undefined) {
    return undefined;
  }
  const entryNames = new Set(history.entries.map((file) => unhashed(file)));
  const now = byName(weight.files.filter(({ file }) => kindOf(file) === kind));
  const changes = Object.entries(now)
    .map(([name, bytes]) => ({ change: bytes - (before.files[name] ?? 0), name }))
    .filter(({ change }) => change >= leastChange)
    .toSorted((left, right) => right.change - left.change);
  if (changes.length === 0) {
    return undefined;
  }
  const named = changes.slice(0, namedAtMost).map(({ name, change }) => {
    const isNew = before.files[name] === undefined;
    return `${name} ${isNew ? "is new at" : "grew"} ${shown(change)} kB`;
  });
  return {
    entry: changes.some(({ name }) => entryNames.has(name)),
    text: `since it last passed, on ${before.at.slice(0, "YYYY-MM-DD".length)}, ${listed(named)}`,
  };
}

/** The fix of a route over its budget: when the entry grew, what moves code into it; else a lazy import. */
function overFix(entryGrew: boolean): string {
  return entryGrew
    ? "move each value import out of src/routes.ts and the modules it imports, as a filter's options read from the generated client, which puts code in the entry that a lazy page would load only when it opens, or raise the route's budget in vite.config.ts if the page needs it all."
    : "load what the page does not show at first through a lazy import, or raise the route's budget in vite.config.ts if the page needs it all.";
}

/** The budget a route with none of its own is held to: the largest the app gives any route, of each kind. */
function largestBudget(budget: Budget): RouteBudget {
  const budgets = Object.values(budget);
  return {
    css: Math.max(...budgets.map(({ css }) => css)),
    js: Math.max(...budgets.map(({ js }) => js)),
  };
}

/** A route's budget, and whether it is its own. */
function budgetFor(
  route: string,
  budget: Budget,
): { readonly given: RouteBudget; readonly own: boolean } {
  const own = budget[route];
  return own === undefined
    ? { given: largestBudget(budget), own: false }
    : { given: own, own: true };
}

/** Kilobytes rounded up to the next ten above `bytes` and a twentieth more, as a budget to give. */
function roundedUp(bytes: number): number {
  const step = 10;
  const margin = 1.05;
  return Math.ceil((bytes * margin) / bytesPerKilobyte / step) * step;
}

/** A route over its budget in one kind: what it loaded, the kind, the budget it is held to, and the history. */
interface Over {
  readonly weight: RouteWeight;
  readonly kind: "css" | "js";
  readonly held: { readonly given: RouteBudget; readonly own: boolean };
  readonly history: BudgetHistory;
}

/** The `ERROR` line of a route over its budget in `kind`. */
function overLine({ weight, kind, held: { given, own }, history }: Over): string {
  const what = kind === "js" ? "JavaScript" : "CSS";
  const loads = `loads ${shown(weight[kind])} kB of ${what} gzipped`;
  const opening = own
    ? `${weight.route} ${loads}, over its budget of ${String(given[kind])} kB`
    : `${weight.route} has no budget of its own and ${loads}, over the app's largest, ${String(given[kind])} kB, which holds such a route`;
  const change = grown(weight, kind, history);
  const parts = [opening, largest(weight, kind, history.entries), change?.text].filter(
    (part) => part !== undefined,
  );
  if (!own) {
    const line = `"${weight.route}": { css: ${String(roundedUp(weight.css))}, js: ${String(roundedUp(weight.js))} }`;
    return `ERROR ${parts.join("; ")}: give it a budget in vite.config.ts, as ${line}, if the page needs it all, or load what it does not show at first through a lazy import.`;
  }
  return `ERROR ${parts.join("; ")}: ${overFix(change?.entry ?? false)}`;
}

/** The lines for one route: its weight against its budget, or an `ERROR` line for each kind it loads too much of. */
function routeLines(
  weight: RouteWeight,
  budget: Budget,
  { history, width }: { readonly history: BudgetHistory; readonly width: number },
): string[] {
  const held = budgetFor(weight.route, budget);
  const over = (["js", "css"] as const).filter(
    (kind) => weight[kind] > held.given[kind] * bytesPerKilobyte,
  );
  if (over.length === 0) {
    const whose = held.own ? "" : ", by the app's largest budget, as it has none of its own";
    return [
      `${weight.route.padEnd(width)}  JS ${shown(weight.js)} of ${String(held.given.js)} kB, CSS ${shown(weight.css)} of ${String(held.given.css)} kB, gzipped${whose}`,
    ];
  }
  return over.map((kind) => overLine({ held, history, kind, weight }));
}

const noHistory: BudgetHistory = { entries: [], passed: {} };

/** Whether a route's lines hold an `ERROR` line. */
function failed({ lines }: { readonly lines: readonly string[] }): boolean {
  return lines.some((line) => line.startsWith("ERROR"));
}

/** One line a route, in the order weighed, whether any route is over its budget, and the routes that passed, whose
 * weights are recorded as their last pass. A route the budget does not name is held to the largest it gives. */
function verdict(
  weights: readonly RouteWeight[],
  budget: Budget,
  history: BudgetHistory = noHistory,
): {
  readonly lines: readonly string[];
  readonly over: boolean;
  readonly passed: readonly RouteWeight[];
} {
  const width = Math.max(...weights.map(({ route }) => route.length));
  const judged = weights.map((weight) => ({
    lines: routeLines(weight, budget, { history, width }),
    weight,
  }));
  return {
    lines: judged.flatMap(({ lines }) => lines),
    over: judged.some((route) => failed(route)),
    passed: judged.filter((route) => !failed(route)).map(({ weight }) => weight),
  };
}

export { budgetArgs, budgetOf, kindOf, passedWeight, unhashed, verdict };
export type { Budget, BudgetHistory, LoadedFile, PassedWeight, RouteBudget, RouteWeight };
